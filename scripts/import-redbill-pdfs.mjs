import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execFileSync } from 'child_process';
import { computeInvoiceTotals, GST_SPLIT_EXACT } from '../src/utils.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PARTIES_PDF = path.join(ROOT, 'public/22_Party_Redbill_App_1796487261515.pdf');
const ITEMS_PDF = path.join(ROOT, 'public/32_Items_Redbill_App_1796487242982.pdf');
const BILLS_PDF = path.join(ROOT, 'public/101_bills_redbill_app__1796486938750.pdf');

const pdftotext = (pdfPath) => execFileSync('pdftotext', ['-layout', pdfPath, '-'], { encoding: 'utf8', maxBuffer: 25 * 1024 * 1024 });

const ddmmyyyyToIso = (s) => {
  const m = String(s || '').trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
};

const cleanSpace = (s) => String(s || '').replace(/\s+/g, ' ').trim();

function parseParties(text) {
  const lines = text.split('\n');
  const hdrIdx = lines.findIndex((l) => /^\s*Sr\s+Party\s+GST No\./i.test(l));
  if (hdrIdx < 0) throw new Error('Could not find Customers table header');
  const hdr = lines[hdrIdx];
  const cParty = hdr.indexOf('Party');
  const cGst = hdr.indexOf('GST No.');
  const cCity = hdr.indexOf('City');

  const rows = [];
  for (let i = hdrIdx + 1; i < lines.length; i++) {
    const line = lines[i].replace(/\f/g, '');
    if (!line.trim() || /^\s*No\s*$/.test(line)) continue;
    const srMatch = line.match(/^\s*(\d+)\s+/);
    const phoneM = line.match(/\s{2,}(\d{7,12})\s*$/);
    const bodyEnd = phoneM ? line.length - phoneM[0].length : line.length;
    const phonePart = phoneM ? phoneM[1].trim() : '';
    if (srMatch && line.indexOf(srMatch[1]) < cParty) {
      rows.push({
        sr: Number(srMatch[1]),
        name: line.slice(cParty, cGst).trim(),
        gstin: line.slice(cGst, cCity).trim(),
        cityRaw: line.slice(cCity, bodyEnd).trim(),
        phone: phonePart,
      });
    } else if (rows.length > 0) {
      const prev = rows[rows.length - 1];
      const nameCont = line.slice(cParty, cGst).trim();
      const gstCont = line.slice(cGst, cCity).trim();
      const cityCont = line.slice(cCity, bodyEnd).trim();
      if (nameCont) prev.name = `${prev.name} ${nameCont}`.trim();
      if (gstCont) prev.gstin = `${prev.gstin}${gstCont}`.trim();
      if (cityCont) prev.cityRaw = `${prev.cityRaw}${cityCont}`.trim();
      if (phonePart) prev.phone = `${prev.phone}${phonePart}`.trim();
    }
  }

  return rows.map((r) => {
    let city = '';
    let state = '';
    if (r.cityRaw) {
      const parts = r.cityRaw.split(',').map((s) => s.trim());
      city = parts[0] || '';
      state = parts[1] || '';
      if (state) {
        state = state.replace(/\b\w/g, (c) => c.toUpperCase());
      }
      if (city) {
        city = city.replace(/\b\w/g, (c) => c.toUpperCase());
      }
    }
    return {
      id: `redbill_party_${r.sr}`,
      name: cleanSpace(r.name),
      gstin: r.gstin.toUpperCase(),
      address: '',
      city,
      pin: '',
      state,
      country: 'India',
      email: '',
      phone: r.phone,
      isSEZ: false,
    };
  });
}

function parseItems(text) {
  const lines = text.split('\n');
  const hdrIdx = lines.findIndex((l) => /^\s*Sr\s+Name\s+Buying Price/i.test(l));
  if (hdrIdx < 0) throw new Error('Could not find Product List header');
  const hdr = lines[hdrIdx];
  const cName = hdr.indexOf('Name');
  const cBuy = hdr.indexOf('Buying Price');
  const cSell = hdr.indexOf('Selling Price');
  const cMrp = hdr.indexOf('MRP');
  const cUnit = hdr.indexOf('Unit');

  const rows = [];
  for (let i = hdrIdx + 1; i < lines.length; i++) {
    const line = lines[i].replace(/\f/g, '');
    if (!line.trim() || /^\s*No\s*$/.test(line)) continue;
    const srMatch = line.match(/^\s*(\d+)\s+/);
    if (srMatch && line.indexOf(srMatch[1]) < cName) {
      const tail = line.slice(cUnit).trim();
      const um = tail.match(/^([A-Za-z]+)\s+(.*)$/);
      rows.push({
        sr: Number(srMatch[1]),
        name: line.slice(cName, cBuy).trim(),
        buy: line.slice(cBuy, cSell).trim(),
        sell: line.slice(cSell, cMrp).trim(),
        mrp: line.slice(cMrp, cUnit).trim(),
        unit: um ? um[1].trim() : tail,
        hsnRate: um ? um[2].trim() : '',
      });
    } else if (rows.length > 0) {
      const prev = rows[rows.length - 1];
      const nameCont = line.slice(cName, cBuy).trim();
      const hsnCont = line.slice(cUnit).trim();
      if (nameCont) prev.name = `${prev.name} ${nameCont}`.trim();
      if (hsnCont) prev.hsnRate = `${prev.hsnRate} ${hsnCont}`.trim();
    }
  }

  return rows.map((r) => {
    const hr = cleanSpace(r.hsnRate).replace(/%$/, '');
    let halfRate = 0;
    let hsn = '';
    const m = hr.match(/^(\d+(?:\.\d+)?)\s*-\s*(\d*)$/);
    if (m) {
      halfRate = parseFloat(m[1]) || 0;
      hsn = m[2] || '';
    }
    const sellingPrice = parseFloat(r.sell) || 0;
    const purchasePrice = parseFloat(r.buy) || 0;
    const mrpVal = parseFloat(r.mrp);
    return {
      id: `redbill_item_${r.sr}`,
      name: cleanSpace(r.name),
      hsn,
      purchasePrice,
      sellingPrice,
      rate: sellingPrice,
      ...(Number.isFinite(mrpVal) && mrpVal > 0 ? { mrp: mrpVal } : {}),
      taxPercent: Math.round(halfRate * 2 * 100) / 100,
      gstTreatment: '',
      unit: r.unit || 'nos',
      kind: 'goods',
      description: '',
    };
  });
}

function parseBillPage(pageText, pageNum, profile) {
  const lines = pageText.split('\n');
  const firstNonEmpty = lines.find((l) => l.trim())?.trim() || '';
  const invoiceType = /^Quotation$/i.test(firstNonEmpty) ? 'quotation' : 'tax-invoice';

  // Invoice/Quotation number & dated
  const metaMatch = pageText.match(/(?:Invoice|Quotation)\s+No:\s+Dated\s*\n(?:[^\n]*\n){0,2}?.*?\s{2,}((?:Invoice|Quotation)\s*[^\s]+(?:\s+\d+)?|\S+)\s+(\d{2}\/\d{2}\/\d{4})/i);
  if (!metaMatch) throw new Error(`Page ${pageNum}: Could not parse Invoice No / Date`);
  const invoiceNumber = cleanSpace(metaMatch[1]);
  const invoiceDate = ddmmyyyyToIso(metaMatch[2]);

  // Buyer block: from "Buyer (Bill To)" down to "Sr." header
  const buyerStart = lines.findIndex((l) => /Buyer \(Bill To\)/i.test(l));
  const srHeaderIdx = lines.findIndex((l) => /^\s*Sr\.\s+Description of Goods/i.test(l));
  if (buyerStart < 0 || srHeaderIdx < 0) throw new Error(`Page ${pageNum} (${invoiceNumber}): Missing Buyer or Items header`);

  const buyerLines = [];
  for (let i = buyerStart + 1; i < srHeaderIdx; i++) {
    // Only take left half (before column ~58 where right-side metadata starts)
    const left = lines[i].slice(0, 58).trim();
    if (left) buyerLines.push(left);
  }
  const buyer = { name: '', address: '', city: '', pin: '', state: '', country: 'India', gstin: '', email: '', phone: '', isSEZ: false };
  const addrLines = [];
  for (const bl of buyerLines) {
    if (/^City\s*:/i.test(bl)) {
      const cm = bl.match(/^City\s*:\s*(.+?)(?:,\s*([^,-]+?))?(?:\s*-\s*(\d{5,6}))?\s*$/i);
      if (cm) {
        buyer.city = (cm[1] || '').trim();
        if (cm[2] && !buyer.state) buyer.state = cm[2].trim();
        if (cm[3]) buyer.pin = cm[3].trim();
      }
    } else if (/^GSTIN\/UIN\s*:/i.test(bl)) {
      buyer.gstin = bl.replace(/^GSTIN\/UIN\s*:\s*/i, '').trim().toUpperCase();
    } else if (/^State Name\s*:/i.test(bl)) {
      const sm = bl.match(/^State Name\s*:\s*(.+?)\s*Code\s*:/i);
      if (sm && sm[1].trim()) buyer.state = sm[1].trim();
    } else if (/^Email\s*:/i.test(bl)) {
      buyer.email = bl.replace(/^Email\s*:\s*/i, '').trim();
    } else if (/^Mobile\s*:/i.test(bl)) {
      buyer.phone = bl.replace(/^Mobile\s*:\s*/i, '').trim();
    } else if (!buyer.name) {
      buyer.name = bl;
    } else {
      addrLines.push(bl);
    }
  }
  buyer.address = addrLines.join('\n');

  // Parse HSN summary table first so we know exact GST rate per HSN
  const hsnStart = lines.findIndex((l) => /^\s*HSN\/SAC\s+Taxable value/i.test(l));
  const hsnRates = new Map();
  let dominantRate = 18;
  if (hsnStart >= 0) {
    for (let i = hsnStart + 1; i < lines.length; i++) {
      const l = lines[i];
      if (/^\s*Total\b/i.test(l)) break;
      const hm = l.match(/^\s*(\d+)\s+(\d+\.\d+)\s+(\d+\.\d+)%\s+(\d+\.\d+)\s+(\d+\.\d+)%\s+(\d+\.\d+)\s+(\d+\.\d+)\s*$/);
      if (hm) {
        const rate = Math.round((parseFloat(hm[3]) + parseFloat(hm[5])) * 100) / 100;
        hsnRates.set(hm[1], rate);
        dominantRate = rate;
      } else {
        const im = l.match(/^\s*(\d+)\s+(\d+\.\d+)\s+(\d+\.\d+)%\s+(\d+\.\d+)\s+(\d+\.\d+)\s*$/);
        if (im) {
          const rate = Math.round(parseFloat(im[3]) * 100) / 100;
          hsnRates.set(im[1], rate);
          dominantRate = rate;
        }
      }
    }
  }

  // Parse line items and tax totals
  const hdrLine = lines[srHeaderIdx];
  const colDesc = hdrLine.indexOf('Description');
  const colHsn = hdrLine.indexOf('HSN/SAC');
  const totalRowIdx = lines.findIndex((l, idx) => idx > srHeaderIdx && /\bTotal\b/.test(l) && /\d+\.\d{2}\s*$/.test(l));
  if (totalRowIdx < 0) throw new Error(`Page ${pageNum} (${invoiceNumber}): Missing Total row`);

  const rawItems = [];
  let parsedCgst = 0;
  let parsedSgst = 0;
  let parsedIgst = 0;
  let parsedRoundOff = 0;

  for (let i = srHeaderIdx + 1; i < totalRowIdx; i++) {
    const l = lines[i];
    if (!l.trim()) continue;
    const cg = l.match(/^\s*CGST\s+(-?\d+\.\d{2})\s*$/);
    if (cg) { parsedCgst = parseFloat(cg[1]); continue; }
    const sg = l.match(/^\s*(?:SGST|UTGST)\s+(-?\d+\.\d{2})\s*$/);
    if (sg) { parsedSgst = parseFloat(sg[1]); continue; }
    const ig = l.match(/^\s*IGST\s+(-?\d+\.\d{2})\s*$/);
    if (ig) { parsedIgst = parseFloat(ig[1]); continue; }
    const ro = l.match(/^\s*Round Off\s+(?:-\s+)?(-?\d+\.\d{2})\s*$/);
    if (ro) { parsedRoundOff = parseFloat(ro[1]); continue; }
    // Untaxed charge line below subtotal (e.g. Freight Charge 2000.00 2000.00)
    const chg = l.match(/^\s*([A-Za-z][A-Za-z &/-]{2,40})\s+(\d+\.\d{2})\s+(\d+\.\d{2})\s*$/);
    if (chg && !/^\d+\./.test(l.trim())) {
      rawItems.push({
        id: `charge_${pageNum}_${rawItems.length + 1}`,
        name: cleanSpace(chg[1]),
        hsn: '',
        quantity: 1,
        unit: 'NA',
        rate: parseFloat(chg[3]),
        discount: 0,
        taxPercent: 0,
        cessPercent: 0,
        _pdfAmount: parseFloat(chg[3]),
      });
      continue;
    }
    // Subtotal line (only a number right-aligned)
    if (/^\s*\d+\.\d{2}\s*$/.test(l)) continue;

    const itemMatch = l.match(/^\s*(\d+)\.\s+(.+?)\s{2,}(\d{4,10})?\s*(\d+\.\d+)\s+(\d+\.\d+)\s+([A-Za-z]+)\s+(\d+\.\d+)\s*$/);
    if (itemMatch) {
      const hsn = (itemMatch[3] || '').trim();
      const qty = parseFloat(itemMatch[4]);
      const rate = parseFloat(itemMatch[5]);
      const unit = itemMatch[6].trim();
      const amount = parseFloat(itemMatch[7]);
      const taxPercent = hsn && hsnRates.has(hsn) ? hsnRates.get(hsn) : dominantRate;
      rawItems.push({
        id: `item_${pageNum}_${itemMatch[1]}`,
        name: cleanSpace(itemMatch[2]),
        hsn,
        quantity: qty,
        unit,
        rate,
        discount: 0,
        taxPercent,
        cessPercent: 0,
        _pdfAmount: amount,
      });
    } else if (rawItems.length > 0) {
      // Wrapped item description continuation before subtotal
      const cont = l.slice(Math.max(0, colDesc - 2), colHsn > 0 ? colHsn : 65).trim();
      if (cont && !/^(CGST|SGST|IGST|Round Off)$/i.test(cont)) {
        rawItems[rawItems.length - 1].name = `${rawItems[rawItems.length - 1].name} ${cont}`.trim();
      }
    }
  }

  const totalLineMatch = lines[totalRowIdx].match(/(\d+\.\d{2})\s*$/);
  const parsedTotal = totalLineMatch ? parseFloat(totalLineMatch[1]) : 0;

  // Extract Terms & Conditions
  const termsStart = lines.findIndex((l) => /TERMS & CONDITIONS/i.test(l));
  const compGenIdx = lines.findIndex((l) => /This is computer generated/i.test(l));
  const termLines = [];
  if (termsStart >= 0) {
    const end = compGenIdx > termsStart ? compGenIdx : lines.length;
    for (let i = termsStart + 1; i < end; i++) {
      const left = lines[i].replace(/Authorised Signatory\s*$/i, '').trim();
      if (left) termLines.push(left);
    }
  }
  const customTerms = termLines.join('\n');

  const invoiceOptions = {
    pdfStyle: 'tally-classic',
    gstSplit: GST_SPLIT_EXACT,
    showGST: true,
    showState: true,
    showGSTIN: true,
    showPlaceOfSupply: true,
    showHSN: true,
    showDiscount: false,
    showBankDetails: true,
    showUPI: false,
    showLogo: false,
    showSignature: true,
    showSignatoryText: true,
    showTerms: true,
    showNotes: true,
    showAmountWords: true,
    showDueDate: false,
    showItemQty: true,
    showItemUnit: true,
    showRateColumn: true,
    showRoundOff: true,
    showHsnSummary: true,
    currency: 'INR',
  };

  const items = rawItems.map(({ _pdfAmount: _drop, ...it }) => it);
  const details = { invoiceNumber, invoiceDate, placeOfSupply: buyer.state || profile.state };
  const totals = computeInvoiceTotals({
    items,
    profile,
    client: buyer,
    details,
    showGST: true,
    taxInclusive: false,
    invoiceOptions,
  });

  // Reconcile if RedBill rounded slightly differently from automatic round-off
  const diff = Math.round((parsedTotal - totals.total) * 100) / 100;
  if (Math.abs(diff) > 0.005) {
    totals.roundOff = Math.round((totals.roundOff + diff) * 100) / 100;
    totals.total = parsedTotal;
  }

  return {
    id: invoiceNumber,
    clientName: buyer.name,
    invoiceNumber,
    invoiceDate,
    invoiceType,
    currency: 'INR',
    totalAmount: totals.total,
    totalTaxAmount: totals.totalTaxAmount,
    status: invoiceType === 'quotation' ? 'unpaid' : 'paid',
    paidAmount: invoiceType === 'quotation' ? 0 : totals.total,
    payments: invoiceType === 'quotation' ? [] : [{
      id: `pay_import_${pageNum}`,
      date: invoiceDate,
      amount: totals.total,
      mode: 'bank',
      note: 'Imported from RedBill PDF',
    }],
    createdAt: `${invoiceDate}T12:00:00.000Z`,
    data: {
      profile,
      client: buyer,
      details,
      items,
      totals,
      invoiceType,
      customTerms,
      customNotes: '',
      extraSections: [],
      invoiceOptions,
      taxInclusive: false,
      termsTemplateId: 'default',
    },
    _verify: { parsedTotal, parsedCgst, parsedSgst, parsedIgst, parsedRoundOff, diff },
  };
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const partiesText = pdftotext(PARTIES_PDF);
  const itemsText = pdftotext(ITEMS_PDF);
  const billsText = pdftotext(BILLS_PDF);

  const profile = {
    id: 'b_enterprise',
    businessName: 'B.ENTERPRISE',
    address: 'kalipahari',
    city: 'Asansol',
    pin: '713339',
    state: 'West Bengal',
    country: 'India',
    gstin: '19ADQPR2896E1ZT',
    pan: 'ADQPR2896E',
    email: 'benterprise1974@gmail.com',
    phone: '6294545305',
    bankName: 'State Bank of India',
    accountNumber: '42754852706',
    ifsc: 'SBIN0002089',
    swift: '',
    logo: '',
    signature: '',
    upiId: '',
    googleClientId: '',
    googleDriveFolder: 'GST Billing Invoices',
    showInMenu: true,
    paymentAccounts: [{
      id: 'legacy',
      label: 'State Bank of India',
      bankName: 'State Bank of India',
      accountHolderName: 'B.ENTERPRISE',
      accountNumber: '42754852706',
      ifsc: 'SBIN0002089',
      isDefault: true,
    }],
  };

  const clients = parseParties(partiesText);
  const products = parseItems(itemsText);
  const pages = billsText.split('\f').filter((p) => p.trim());
  const bills = pages.map((p, idx) => parseBillPage(p, idx + 1, profile));

  // Enrich clients with street address, PIN, email, phone from bills (newest bill wins)
  const clientByName = new Map();
  for (const c of clients) {
    const k = `${c.name.toLowerCase()}|${c.gstin.toLowerCase()}`;
    if (!clientByName.has(k)) clientByName.set(k, c);
  }
  for (const b of bills) {
    const bc = b.data.client;
    const exactKey = `${bc.name.toLowerCase()}|${(bc.gstin || '').toLowerCase()}`;
    let match = clientByName.get(exactKey)
      || clients.find((c) => c.gstin && bc.gstin && c.gstin === bc.gstin)
      || clients.find((c) => c.name.toLowerCase() === bc.name.toLowerCase() && (!c.city || !bc.city || c.city.toLowerCase() === bc.city.toLowerCase()));
    if (match) {
      if (!match.address && bc.address) match.address = bc.address;
      if (!match.pin && bc.pin) match.pin = bc.pin;
      if (!match.state && bc.state) match.state = bc.state;
      if (!match.email && bc.email) match.email = bc.email;
      if (!match.phone && bc.phone) match.phone = bc.phone;
      if (!match.gstin && bc.gstin) match.gstin = bc.gstin;
    } else if (bc.name) {
      const added = { id: `redbill_party_extra_${clients.length + 1}`, ...bc };
      clients.push(added);
      clientByName.set(exactKey, added);
    }
  }

  // Add any missing items found in bills that aren't in the 32 items list
  const productNames = new Set(products.map((p) => p.name.toLowerCase()));
  for (const b of bills) {
    for (const it of b.data.items) {
      if (!productNames.has(it.name.toLowerCase())) {
        productNames.add(it.name.toLowerCase());
        products.push({
          id: `redbill_item_extra_${products.length + 1}`,
          name: it.name,
          hsn: it.hsn || '',
          purchasePrice: 0,
          sellingPrice: it.rate,
          rate: it.rate,
          taxPercent: it.taxPercent,
          gstTreatment: '',
          unit: it.unit || 'nos',
          kind: 'goods',
          description: '',
        });
      }
    }
  }

  const termsText = bills[0]?.data?.customTerms || '1) Time of delivery will be applicable\n2)Goods once sold cant be taken back\n3)10% P.A. will be charged if payment not recived within 45 days of delivery\n4)Subject to Asansol Jurisdiction only';
  const termsTemplates = [{ id: 'default', name: 'B.ENTERPRISE Terms', content: termsText }];

  const diffs = bills.filter((b) => Math.abs(b._verify.diff) > 0.05);
  console.log(`Parsed: ${clients.length} clients, ${products.length} products, ${bills.length} bills/quotations (${bills.filter((b) => b.invoiceType === 'quotation').length} quotations).`);
  console.log(`Total sum check: ${bills.length - diffs.length}/${bills.length} exact within ₹0.05 (larger diffs: ${diffs.length}).`);
  if (diffs.length) {
    console.log('Sample diffs:', diffs.slice(0, 10).map((d) => ({ inv: d.invoiceNumber, ...d._verify })));
  }

  const cleanBills = bills.map(({ _verify: _drop, ...rest }) => rest);

  if (dryRun) return;

  const portFile = path.join(ROOT, 'data/port.txt');
  const port = fs.existsSync(portFile) ? fs.readFileSync(portFile, 'utf8').trim() : '47371';
  const res = await fetch(`http://127.0.0.1:${port}/api/import?overwrite=1`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      profile,
      profiles: [profile],
      clients,
      products,
      bills: cleanBills,
      termsTemplates,
    }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`Import failed (${res.status}): ${JSON.stringify(body)}`);
  console.log('Import result:', JSON.stringify(body));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

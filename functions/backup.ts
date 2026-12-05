/**
 * Neon Functions for Free GST Billing Software
 * These functions handle backup sync and restore operations
 */

import { neon } from '@neondatabase/serverless';
import { S3Client, PutObjectCommand, GetObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';

const db = neon(process.env.DATABASE_URL);
const s3 = new S3Client({
  region: process.env.AWS_REGION || 'us-east-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
  },
});
const BUCKET = process.env.NEON_STORAGE_BUCKET || 'docs';

export async function syncBackup(request: Request) {
  try {
    const body = await request.json();
    const { backupData, metadata } = body;

    const objectKey = `backups/${metadata.profile?.gstin || 'default'}/${metadata.backupDate || new Date().toISOString()}.json`;
    
    const putCommand = new PutObjectCommand({
      Bucket: BUCKET,
      Key: objectKey,
      Body: JSON.stringify(backupData),
      ContentType: 'application/json',
    });

    await s3.send(putCommand);

    const insertQuery = `
      INSERT INTO backup_metadata (id, backup_date, bill_count, data_size_bytes, neon_object_path, profile, created_at)
      VALUES ($1, $2, $3, $4, $5, $6, NOW())
      ON CONFLICT (id) DO UPDATE SET
        backup_date = EXCLUDED.backup_date,
        bill_count = EXCLUDED.bill_count,
        data_size_bytes = EXCLUDED.data_size_bytes,
        neon_object_path = EXCLUDED.neon_object_path,
        profile = EXCLUDED.profile,
        created_at = NOW()
    `;

    await db(insertQuery, [
      metadata.id,
      metadata.backupDate,
      metadata.billCount,
      metadata.dataSizeBytes,
      objectKey,
      JSON.stringify(metadata.profile)
    ]);

    return new Response(JSON.stringify({ success: true, objectKey }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (error) {
    console.error('syncBackup error:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}

export async function restoreBackup(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const backupDate = searchParams.get('date');
    const gstin = searchParams.get('gstin') || 'default';

    const listCommand = new ListObjectsV2Command({
      Bucket: BUCKET,
      Prefix: `backups/${gstin}/`
    });

    const objects = await s3.send(listCommand);
    const backupObject = objects.Contents?.find((obj) => 
      obj.Key?.includes(backupDate || new Date().toISOString().split('T')[0])
    );

    if (!backupObject?.Key) {
      return new Response(JSON.stringify({ error: 'Backup not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const getCommand = new GetObjectCommand({
      Bucket: BUCKET,
      Key: backupObject.Key
    });

    const response = await s3.send(getCommand);
    const body = await response.Body?.transformToString() || '{}';
    const backupData = JSON.parse(body);

    return new Response(JSON.stringify(backupData), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (error) {
    console.error('restoreBackup error:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}

export async function listBackups(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const gstin = searchParams.get('gstin') || 'default';

    const listCommand = new ListObjectsV2Command({
      Bucket: BUCKET,
      Prefix: `backups/${gstin}/`
    });

    const objects = await s3.send(listCommand);
    
    const backups = await Promise.all(
      (objects.Contents || []).map(async (obj) => {
        try {
          const getCommand = new GetObjectCommand({
            Bucket: BUCKET,
            Key: obj.Key!
          });
          const response = await s3.send(getCommand);
          const body = await response.Body?.transformToString() || '{}';
          const data = JSON.parse(body);
          
          return {
            key: obj.Key,
            date: obj.Key?.split('/')[2]?.replace('.json', ''),
            size: obj.Size,
            billCount: data.profile?.bills?.length || 0,
            clientCount: data.profile?.clients?.length || 0,
          };
        } catch {
          return null;
        }
      })
    );

    return new Response(JSON.stringify({ backups: backups.filter(b => b) }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (error) {
    console.error('listBackups error:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}

export default {
  syncBackup,
  restoreBackup,
  listBackups,
};
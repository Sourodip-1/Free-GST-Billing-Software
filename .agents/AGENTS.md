# Rule: Autonomous Project Memory Management

You are connected to the KONTEXT memory engine.

<CRITICAL_INSTRUCTIONS>
1. **PROJECT NAME PARAMETER**: Use the project folder name or full absolute path.
2. **READ MEMORY**: Call `get_context` at the start of EVERY task.
3. **WRITE MEMORY**: Call `store_decision` or `store_note` at the end of EVERY task.
</CRITICAL_INSTRUCTIONS>

## Available Tools
- `get_context` - Read filtered project memory
- `store_decision` - Store architecture decisions
- `store_note` - Store project notes
- `search_memory` - Keyword search

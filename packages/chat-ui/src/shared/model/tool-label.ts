/** What Marie reads of a tool of the agent: `read_leave_balance` is "Read leave balance". */
export function toolLabel(tool: string): string {
    const words = tool.replaceAll(/[_-]+/g, ' ').trim();
    return words.charAt(0).toUpperCase() + words.slice(1);
}

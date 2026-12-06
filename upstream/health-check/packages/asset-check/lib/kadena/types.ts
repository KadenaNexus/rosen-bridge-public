/**
 * result of a read-only command, parsed with exact numbers
 */
export interface ChainwebLocalResult {
  result: {
    status: 'success' | 'failure';
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    data?: any;
    error?: { message?: string };
  };
}

/** Which of the three looks a cell gets. Only the cell decides, so every client and replay agrees. */
export function pieceVariant(column: number, row: number): 0 | 1 | 2 {
  let hash = Math.imul(column + 1, 0x9e3779b1) ^ Math.imul(row + 1, 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d);
  return ((hash ^ (hash >>> 13)) >>> 0) % 3 as 0 | 1 | 2;
}

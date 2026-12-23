/** FNV-1a 32-bit — 빠른 클라이언트 checksum */
export function checksumString(input: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (`00000000${(h >>> 0).toString(16)}`).slice(-8)
}

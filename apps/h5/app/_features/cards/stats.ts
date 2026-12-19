export const axes = ['HP', 'PWR', 'DEF', 'MOB', 'INT', 'STL']

export function overall(stats: number[]) {
  return Math.round(stats.reduce((sum, n) => sum + n, 0) / axes.length)
}

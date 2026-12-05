/* The Stock Exchange's numbers (GDD.md, Market, The Stock Exchange; PLAN.md Market depth part 3a).
   shares:  shares each town has (outposts have none).
   bonus:   how much more coins a town earns for each share the player holds (2%: 10 shares give 20%), times the
            Stock Exchange's own upgrades (the empire stat 'share', src/core/tree.js).
   minutes: one share costs this many minutes of the town's coin income, not counting what the shares add, so buying
            never raises the price of the next share.
   avg:     the seconds the income behind the price is averaged over (a boom or a lost wave moves it a little).
   keep:    the price never falls under this share of the highest it has been (a charter cannot make shares cheap for good).
   floor:   the least one share costs.
   found:   nor under this share of what founding its town cost (Market depth part 3c2a, 2026-12-04): with the price at 5
            minutes of an income that starts near nothing, a town just founded sold its shares at the 1K floor, and the
            shares-first bot bought all 10 of Radium Springs' for about 10K and held 11M of them an hour later.
   spread:  a buy costs half of it more and a sale pays half of it less than the price, so a buy and a sale at once
            always lose coins (the M6a target, test/boom.test.js and test/stocks.test.js).
   opens:   the town whose founding opens the Stock Exchange at the Capital (GDD.md: after Thunder Mesa). */
export const STOCKS = { shares: 10, bonus: 0.02, minutes: 5, avg: 600, keep: 0.5, floor: 1000, found: 0.2, spread: 0.01, opens: 'mesa' };

/* News on a town's shares (GDD.md, The Stock Exchange, News; PLAN.md Market depth part 3b). Once the Stock Exchange
   stands, one piece of news at a time falls on a town with shares (never an outpost), never the same town twice in a row
   while there is another.
   first:  seconds after the Stock Exchange stands before the first news.
   gap:    seconds from the start of one news to the next, at random in this range.
   last:   seconds a piece of news lasts.
   up:     good news multiplies the town's share price by this while it lasts.
   down:   bad news multiplies it by this. Bad news only falls on a town whose price would stay over its keep floor
           (STOCKS.keep of its best, STOCKS.floor), so the price never goes under the floor and the row's words stay true.
   bad:    the odds a piece of news is bad, when bad news can fall there.
   lines:  what the news is, read as "<line> in <town>". */
export const NEWS = {
  first: 120, gap: [300, 480], last: 180, up: 1.12, down: 0.88, bad: 0.5,
  lines: { up: ['Gold strike', 'New settlers', 'A rail deal'], down: ['A fire', 'A bank scare', 'A mine flood'] },
};

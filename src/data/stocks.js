/* The Stock Exchange's numbers (GDD.md, Market, The Stock Exchange; PLAN.md Market depth part 3a).
   shares:  shares each town has (outposts have none).
   bonus:   how much more coins a town earns for each share the player holds (2%: 10 shares give 20%), times the
            Stock Exchange's own upgrades (the empire stat 'share', src/core/tree.js).
   minutes: one share costs this many minutes of the town's coin income, not counting what the shares add, so buying
            never raises the price of the next share.
   avg:     the seconds the income behind the price is averaged over (a boom or a lost wave moves it a little).
   keep:    the price never falls under this share of the highest it has been (a charter cannot make shares cheap for good).
   floor:   the least one share costs.
   spread:  a buy costs half of it more and a sale pays half of it less than the price, so a buy and a sale at once
            always lose coins (the M6a target, test/boom.test.js and test/stocks.test.js).
   opens:   the town whose founding opens the Stock Exchange at the Capital (GDD.md: after Thunder Mesa). */
export const STOCKS = { shares: 10, bonus: 0.02, minutes: 5, avg: 600, keep: 0.5, floor: 1000, spread: 0.01, opens: 'mesa' };

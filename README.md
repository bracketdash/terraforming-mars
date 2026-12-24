# Terraforming Mars Tracker

A player board for a solo game of Terraforming Mars (the commercial board game; you need the game itself to play). It keeps your resources, production and terraform rating, and follows the rules of the numbers: the board's bonuses, the standard projects and the production phase.

1. Go here: https://bracketdash.github.io/terraforming-mars/
2. Set your corporation's starting MegaCredits and production with the − and + buttons, or type a number. Under *Card effects*, set what steel and titanium are worth and what a greenery costs, if a card changes them.
3. As you play, use the raise buttons (+2 °C, +1%, +1), the conversions (plants to greenery, heat to temperature) and the standard projects. Each raise adds 1 TR and any bonus the board gives: heat production at −24 °C and −20 °C, an ocean at 0 °C, and a temperature step at 8% oxygen.
4. Tap Production phase at the end of each generation: energy becomes heat, MegaCredits come in (TR plus MC production), and everything else produces. After generation 14, or once Mars is terraformed, the game is over: only final greeneries are left, and it says whether you won.

The menus beside each global number correct it without the bonuses (TR still rises to match the board). Undo takes back a step (a run of taps on one − or + counts as one), Start over begins a new game (Undo brings the old one back), and everything is saved in your browser. Tile placement bonuses, like 2 MC for each ocean next to a new tile, are yours to add.

## How it works

`tracker.js` holds the rules: every action takes a state and gives back a new one, or nothing if a base-game solo game doesn't allow it, with a short log of what changed for the line under Production phase. Any value you set, and any save, is brought back inside the rules: TR can't drop below 14 plus every step raised so far, temperatures move in steps of 2, and MegaCredit production can go as low as −5.

## Built with

[Playset](https://bracketdash.github.io/playset/) draws the page: its stylesheet, the About window and the light / dark / system switch. Its utils plugin saves the board with its undo history. All of it loads from jsDelivr, so the folder is just the page, `app.js` (the page's code), `tracker.js` (the rules) and `styles.css`. Open `index.html` straight from disk, or see it live.

Tests: `npm install`, then `npm test`. `tests/tracker.test.js` checks the limits, raising each parameter and its bonuses, the conversions and the generations. `tests/page.test.js` checks that `index.html` asks for the newest copy of each file. Run `npm run stamp` after changing one, so nobody's browser mixes the new page with an old file it had saved.

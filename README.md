# Terraforming Mars Helper

Help with a solo game of Terraforming Mars (the commercial board game; you need the game itself to play). It keeps your resources, production and terraform rating, plays the rest of the game ahead to see if you'll finish in time, says what to focus on, and tells you whether a card is worth its price.

1. Go here: https://bracketdash.github.io/terraforming-mars/
2. Set your corporation's starting MegaCredits and production with the − and + buttons, or type a number. Under *Card effects*, set what steel and titanium are worth and what a greenery costs, if a card changes them.
3. The box at the top says how the game ends if you play no more cards, how much more money each generation would be enough to win, and what to focus on. The outlined button is what to do if you have no better card.
4. To see if a card is worth it, tap *Check a card*, then put in what it costs and what it gives. It says what that's worth to you now and how it changes your finish. *Play it* pays for the card, with steel or titanium if it can, and puts everything on your board.
5. As you play, use the raise buttons (+2 °C, +1%, +1), the conversions (plants to greenery, heat to temperature) and the standard projects. Each raise adds 1 TR and any bonus the board gives: heat production at −24 °C and −20 °C, an ocean at 0 °C, and a temperature step at 8% oxygen.
6. Tap Production phase at the end of each generation: energy becomes heat, MegaCredits come in (TR plus MC production), and everything else produces. After generation 14, or once Mars is terraformed, the game is over: only final greeneries are left, and it says whether you won.

The menus beside each global number correct it without the bonuses (TR still rises to match the board). Undo takes back a step (a run of taps on one − or + counts as one), Start over begins a new game (Undo brings the old one back), and everything is saved in your browser. Tile placement bonuses, like 2 MC for each ocean next to a new tile, are yours to add.

## How it works

`tracker.js` holds the rules: every action takes a state and gives back a new one, or nothing if a base-game solo game doesn't allow it, with a short log of what changed for the line under Production phase. Any value you set, and any save, is brought back inside the rules: TR can't drop below 14 plus every step raised so far, temperatures move in steps of 2, and MegaCredit production can go as low as −5.

`advice.js` holds the thinking:

- **The finish.** It plays the rest of the game a hundred or so ways, using only conversions and standard projects, and keeps the best. The ways differ in how many power plants to build first, which number to buy first, and whether to leave the steps that heat and plants will cover anyway. Checked against a full search of the last few generations, it finds the best ending nearly every time, and is a step short when it doesn't.
- **What to focus on.** It works out which steps your heat and plants won't cover in time, and points at the dearest gap. Late in the game, new production no longer pays, and it says so.
- **What a card is worth.** Everything a card gives is turned into MegaCredits today. A step on Mars is worth what the standard project costs, heat and plants are worth the steps they buy, and production is worth what arrives in time to be spent. Heat and plants beyond what Mars needs are worth nothing. Money later counts for a little less than money now, because an early raise pays you back every generation. It's an estimate, and in the first few generations it's a bit generous to heat and energy.

What it can't see: your hand, the map, card effects that keep going, and victory points. It's about finishing Mars, which is what wins a solo game. Steel and titanium count at full value, though you need the right cards to spend them.

## Built with

[Playset](https://bracketdash.github.io/playset/) draws the page: its stylesheet, the About window and the light / dark / system switch. Its utils plugin saves the board with its undo history. All of it loads from jsDelivr, so the folder is just the page, `app.js` (the page's code), `tracker.js` (the rules), `advice.js` (the advice) and `styles.css`. Open `index.html` straight from disk, or see it live.

Tests: `npm install`, then `npm test`. `tests/tracker.test.js` checks the limits, raising each parameter and its bonuses, the conversions, the generations and playing cards. `tests/advice.test.js` replays the advice's plans through the rules, and checks them against a full search and its card values against playing ahead. `tests/page.test.js` checks that `index.html` asks for the newest copy of each file. Run `npm run stamp` after changing one, so nobody's browser mixes the new page with an old file it had saved.

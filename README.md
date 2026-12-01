# Peg Count

A blood alcohol estimate for drinkers in India. Log drinks by brand and pour, and see an estimated BAC range, plus when you should fall under India's legal driving limit of 30 mg per 100 ml of blood (Motor Vehicles Act, s.185).

- **Drink strengths:** from the [India ABV DB](https://github.com/vollh4rD/india-abv-db).
- **Model:** Watson total body water, Widmark distribution, first-order absorption (slower after a meal) and zero-order elimination at 0.010–0.020 % per hour. The higher figure is the cautious one. The code is in [`js/bac.js`](js/bac.js), with tests in `js/bac.test.mjs` (`npm test`).
- **Privacy:** the drink log stays in the browser's localStorage.
- **Not a breathalyser, and not advice on whether you can drive.**

The UI is built with the [taste-skill](https://github.com/Leonxlnx/taste-skill) kit (MIT) in `assets/`.

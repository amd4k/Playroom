<div align="center">

<img src="docs/playroom-banner.svg" alt="Playroom: a neon pixel-art arcade with Tic Tac Toe, Snake, and Memory Match" width="100%">

### THREE CLASSICS. ONE MORE ROUND.

**Playroom** is a tiny, colourful arcade for quick breaks and friendly rivalries.

`INSERT COIN` · `PICK A GAME` · `FORGET WHAT TIME IT IS`

</div>

## Choose your portal

| Game | The mission | Controls |
| --- | --- | --- |
| **Tic Tac Toe** | Outsmart your favourite human. Three in a row wins. | Click a square; take turns as X and O. |
| **Snake** | Eat the glowing snacks. Try not to become your own obstacle. | Arrow keys or WASD. Press **Space** to pause. Touch players get on-screen arrows. |
| **Memory Match** | Turn over tiles and find all eight symbol pairs. | Click two cards at a time. Remember what you saw. Music begins with the first card. |

Snake and Memory Match each have independent **Music** and **Effects** switches. Snake music starts when a run begins; its effects cover food pickups and collisions. Memory Match music starts on the first card flip, with effects for flips, matches, misses, and completing the board. Snake also keeps a saved best score, and its pixel board glows like an arcade cabinet. Flip the moon button to switch themes.

## Boot the arcade

You’ll need the Ruby version listed in [`.ruby-version`](.ruby-version), plus the usual Rails dependencies for your platform.

```bash
bin/setup
bin/dev
```

Open [http://localhost:3000](http://localhost:3000), choose a game, and mash that imaginary start button. The soundscape is synthesized in the browser, so there are no audio files to download.

## Under the hood

- Ruby on Rails, Hotwire Stimulus, and a little hand-rolled CSS
- Canvas pixels for Snake; browser Web Audio for its chiptunes and arcade bleeps
- No game engine, external art service, or high score server. Your Snake best lives in your browser.

## Local high-score protocol

1. Fork or clone this repository.
2. Run the setup and fire up the dev server.
3. Pick a game and challenge somebody nearby.
4. Submit your improvements. Bonus points for a new cabinet theme.

<div align="center">

`PLAYER 1 READY?` &nbsp; 🟪 🟦 🟩 🟨 🟥 &nbsp; `PRESS START`

</div>

# Websites

## `inside-arisu/` · Inside the Mind of Ryohei Arisu

HSP3U final project ("Inside the Mind of a Fictional Character") by Charles Bian.
An interactive deck of playing cards about Ryohei Arisu from *Alice in Borderland*, dealt by a
joker in a dim 3D room: click the box to open it (it turns to follow your mouse), click the deck to deal, click a card to read it.

Plain HTML, CSS and JavaScript. No build step: open `inside-arisu/index.html` in a browser to preview.

```
inside-arisu/
  index.html   ← all the words on the page (edit the box at the top)
  style.css    ← colours and layout
  script.js    ← dealing, flipping, the enlarged view
  scene.js     ← the 3D room with the joker dealer, drawn in code (no images)
  ambience.js  ← sound (made in code, no sound files) and the floating dust
  cards/       ← 1.png … 11.png are the card faces, 12.png is the card back
```

### Change the words

Open `inside-arisu/index.html`. Everything you can read on the page (title, name, card names,
screen-reader descriptions, button labels) is in the **EDIT YOUR TEXT HERE** box at the top.
The same box has these switches (set any of them to `false`):

- `roundCorners`: rounded card corners
- `dealerRoom`: the 3D room (`false` gives a plain dark table)
- `sound`: the speaker button in the top corner. Sound always starts off for a new visitor.
- `floatingDust`: dust and embers floating behind the box and the cards

The joker grins at any card whose `rank` or `name` contains the word "Joker"; opening it makes
the lamp flicker. If nobody touches anything for about 14 seconds, he drums his claws.

**Font:** the page is set in Baroque Text JF, a paid font from Adobe Fonts. To show it online,
add it to a web project in Adobe Fonts and paste the project ID into `adobeFontsProject` in the
edit box. Until then the page uses UnifrakturMaguntia, a free blackletter font that looks similar. Keep the quote marks and commas. If the page says "The cards could not be dealt", a quote mark
or comma in that box went missing.

### Swap in your Canva cards

1. In Canva, make each card fill the whole page (no black border around it). The site adds
   the rounded corners, the shadow and the table.
2. Export as PNG and save the files over the placeholders in `inside-arisu/cards/` with exactly
   the same names: `1.png` to `11.png` for the faces and `12.png` for the back.
   Use a lowercase `.png`: online, `1.PNG` and `1.png` are different files.
3. Reload the page. If a card shows "cards/5.png was not found", that file name doesn't match.
4. If a card's words changed, update its `alt` text in the edit box so screen readers say the same thing.

All cards should be the same shape (1000 × 1400 is what the placeholders use).
The site reads the shape from your images, so no code needs to change.

Reading progress (the "x of 11 read" counter) starts fresh each time the page is loaded.

### Put it online

**Netlify Drop**: log in or sign up for free at netlify.com first, then go to
<https://app.netlify.com/drop> and drag the `inside-arisu` folder onto the page.
You'll get a link ending in `.netlify.app` (you can rename it in the project settings).
To update the site later, open the project's **Deploys** page and drag the folder in again.

**GitHub Pages**: in this repository on github.com, go to **Settings → Pages**, choose
**Deploy from a branch**, pick the branch and the `/ (root)` folder, and save. After a minute or two
the site is at `https://charckles.github.io/Websites/inside-arisu/`. On a free account the
repository must be public. Any change pushed to that branch goes live automatically.

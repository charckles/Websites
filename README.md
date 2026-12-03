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
  cards/       ← 1.png … 12.png are the card faces, back.png is the card back
```

### Change the words

Open `inside-arisu/index.html`. Everything you can read on the page (title, name, card names,
screen-reader descriptions, button labels) is in the **EDIT YOUR TEXT HERE** box at the top.
The same box has these switches (set any of them to `false`):

- `roundCorners`: rounded card corners, matched to the corners of your card images
- `dealerRoom`: the 3D room (`false` gives a plain dark table)
- `sound`: sound and the speaker button in the top corner
- `soundStartsOn`: sound is on when the page opens. Browsers block sound until the visitor
  clicks, taps or presses a key, so it starts at their first click (usually on the card box).
  If a visitor presses the speaker button, the page remembers their choice on that computer.
- `floatingDust`: dust and embers floating behind the box and the cards

**Links on a card:** a card can have a `links` list (the Joker "Sources" card does). The
addresses are printed on the card as dot jots in Lora, the serif font on the cards, at the cards'
text size. On the enlarged card they are real links that open in a new tab. To add or remove a
source, add or remove a line in that list. If the list gets too long for the card, the text
shrinks a little to fit.

The joker grins at any card whose `rank` or `name` contains the word "Joker" (the Sources card);
opening it makes the lamp flicker. If nobody touches anything for about 14 seconds, he drums his claws.

**Font:** the page is set in Baroque Text JF, a paid font from Adobe Fonts. To show it online,
add it to a web project in Adobe Fonts and paste the project ID into `adobeFontsProject` in the
edit box. Until then the page uses UnifrakturMaguntia, a free blackletter font that looks similar.

When you edit the box, keep the quote marks and commas. If the page says "The cards could not be
dealt", a quote mark or comma in that box went missing.

### Update a card

The cards are Canva exports, 1000 × 1400. Their white corner tips have been made see-through,
so the PNGs have real rounded corners.

1. Export the card from Canva as PNG and save it over the old file in `inside-arisu/cards/` with
   exactly the same name: `1.png` to `12.png` for the faces (in dealing order) and `back.png`
   for the back. Use a lowercase `.png`: online, `1.PNG` and `1.png` are different files.
2. Reload the page. If a card shows "cards/5.png was not found", that file name doesn't match.
3. If a card's words changed, update its `name` and `alt` text in the edit box so the title and
   what screen readers say still match the card.

A fresh Canva export has white corner tips again. You don't need to fix them: the site rounds the
corners to match the card (`--corner` for the faces and `--corner-back` for the back, near the top
of `style.css`). All cards should be the same shape; the site reads the shape from your images,
so no code needs to change.

Reading progress (the "x of 12 read" counter) starts fresh each time the page is loaded.

### Put it online

**Netlify Drop**: log in or sign up for free at netlify.com first, then go to
<https://app.netlify.com/drop> and drag the `inside-arisu` folder onto the page.
You'll get a link ending in `.netlify.app` (you can rename it in the project settings).
To update the site later, open the project's **Deploys** page and drag the folder in again.

**GitHub Pages**: in this repository on github.com, go to **Settings → Pages**, choose
**Deploy from a branch**, pick the branch and the `/ (root)` folder, and save. After a minute or two
the site is at `https://charckles.github.io/Websites/inside-arisu/`. On a free account the
repository must be public. Any change pushed to that branch goes live automatically.

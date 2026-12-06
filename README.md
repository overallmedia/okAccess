<p><img src="brand/okaccess_landscape_logotype_plain.svg" alt="" width="280"></p>

# okAccess

A small accessibility panel for any website, made and maintained by **[overall.it](https://www.overall.it)**.
One JavaScript file, about 17 KB gzipped, that you host yourself. No tracking, no account, no licence
key, no external requests, free under the MIT licence.

Visitors open it from a small button or tab and adjust the page to their needs: larger text, more
spacing, high contrast, a dark theme, no animations. Their choices are remembered on their device.

It comes in two forms:

- **a script** you add to any site by hand → [Install on any site](#install-on-any-site)
- **a WordPress plugin** → [Install on WordPress](#install-on-wordpress)

## Why okAccess

- **Tiny.** One request, about 17 KB gzipped (58 KB uncompressed). No fonts, no images, no CSS file:
  icons are inline, and the panel is built only when someone opens it.
- **No tracking, no third party.** The file is served from your own site and never contacts any other
  server. No cookies, no analytics, no telemetry. Preferences stay in the visitor's browser
  (`localStorage`).
- **No dependencies and no lock-in.** No framework, no build step, no account, no licence check that
  can fail or expire. If you remove the script tag, it is gone.
- **Free.** MIT licence, for personal and commercial sites.
- **Stays out of your page's way.** The panel lives in a Shadow DOM, so your CSS does not break it and
  its CSS does not touch your layout. Adjustments are plain CSS switched on from one attribute on
  `<html>`, so content loaded later is covered too. Nothing runs while no option is on.
- **Remembers.** Choices persist from page to page and are re-applied as soon as the script runs.
- **Usable by the people it is for.** The panel works with the keyboard (Tab, Enter, Space, Escape),
  moves and returns focus correctly, and exposes its state to assistive technology.
- **Respects the system.** If the visitor's device asks for reduced motion, animations are stopped by
  default.
- **Five languages** built in: Italian, English, French, German, Spanish.

## Who makes it

okAccess is developed and maintained by **[Overall](https://www.overall.it)**, an Italian software
company: bespoke software and systems integration, and, through Overall Media, the okTicket ticketing
platform and the websites we build.

We wrote okAccess for our own sites and for those of our clients, and it runs there in production. That
is also how it is maintained: what we fix or improve for those sites lands in this repository.

We give it away because making a page easier to read should not depend on a legal obligation or on a
budget. Why we think so, and how the panel came about, is told on
[Overall Lab](https://overall.it/lab/okaccess/).

The panel carries one small credit at the bottom, "okAccess · free component", which links to this
repository. It is the only trace of us on your site: no call home, no counter, nothing to sign up for.

You are free to remove it: the MIT licence lets you change the file as you like. If you want to help
okAccess grow, leave it as it is. It will always point to this project, and some of the people who
follow it will be the ones who help us make the panel better.

## What it is not

okAccess lets visitors adjust how a page looks. It does **not** make a website accessible or compliant
with WCAG, EN 301 549, the European Accessibility Act, the ADA or any other standard or law. No widget
can: keyboard access, labels, headings, alternative text, focus order and colour contrast are built
into the page itself.

For the same reason okAccess never rewrites your page's ARIA attributes, never claims to "fix" a page
automatically, and never tries to detect assistive technology. It is an honest extra on top of a site
that is being built properly, not a substitute for doing so.

## What visitors can change

| Option | What it does |
|---|---|
| Text size | Six steps from 100% to 200%. Works on sites sized in `px` too, not only `rem`; form fields grow with their text. The launcher keeps its size. |
| Text spacing | Line height 1.5, letter spacing 0.12em, word spacing 0.16em (the WCAG 1.4.12 values). |
| More readable font | Switches text to a plain system sans-serif (no font download). Icon fonts are left alone. |
| Align text left | Turns justified and centred text into left-aligned text, easier to follow line after line. |
| High contrast | Black text on white, underlined blue links, visible borders on controls. Selected items are inverted so they stay evident. |
| Dark theme | Inverts the light parts of the page; photos, videos and blocks that are already dark keep their real colours. |
| Greyscale | Removes colour from the whole page. |
| Highlight links and buttons | Underlines text links and draws a ring around everything else that can be clicked: buttons, links shaped as boxes, logos and icons, and plain elements the page turns into controls (calendar days, time slots, cards), including those added later. Disabled items are left alone. Adds a strong focus ring for keyboard users. |
| Highlight headings | Draws a frame around every heading, so the structure of the page shows at a glance. |
| Stop animations | Stops CSS animations and transitions, jQuery animations, autoplaying videos, Lottie players and the animations inside inline SVGs (SMIL). An animation drawn by the page's own script can follow the same switch: see [Animations drawn by your own scripts](#animations-drawn-by-your-own-scripts). |
| Mute sounds | Silences the audio and video players of the page, including those that start later. Players inside an embedded frame (a video from another site) are out of reach. |
| Large cursor | A large, high-contrast mouse pointer. Shown only on devices with a mouse. |
| Reading guide | A horizontal bar that follows the pointer. Shown only on devices with a mouse. |
| Reading mask | Dims the page except a band around the pointer. Shown only on devices with a mouse. |
| Reset | Puts everything back as it was. |

## Install on any site

1. Download [`okaccess.js`](okaccess.js) and upload it to your site, for example to `/okaccess/okaccess.js`.
2. Add this line inside `<head>` on every page:

```html
<script async src="/okaccess/okaccess.js"></script>
```

That is all. A round button appears in the bottom-left corner.

The script is `async`: it never delays the rendering of your page.

> **Prefer no upload at all?** Once you trust a released version you can load it from jsDelivr:
> `https://cdn.jsdelivr.net/gh/overallmedia/okAccess@1.2.0/okaccess.js`. Bear in mind that this makes
> your pages contact a third-party server, which hosting the file yourself avoids.

### Options

Options are `data-` attributes on the script tag. All are optional.

| Attribute | Values | Default |
|---|---|---|
| `data-launcher` | `tab` (a small tab flush to the side of the screen) · `none` (no button: [use your own](#open-it-from-your-own-button)) | a round floating button |
| `data-position` | `bottom-left` · `bottom-right` · `top-left` · `top-right` · `footer-left` · `footer-right` (a tab flush to the bottom edge of the screen, whatever `data-launcher` says) | `bottom-left` |
| `data-lang` | `it` · `en` · `fr` · `de` · `es` | the page's `<html lang>`, else English |
| `data-accent` | any CSS colour, e.g. `#0a7d5a` | `#1a4fd6` |
| `data-accent-text` | the colour of icons and text shown on the accent. Set a dark one when the accent is light, e.g. `#1a1a1d` on a yellow | `#fff` |
| `data-media` | a CSS selector for elements that show photos as CSS backgrounds, so the dark theme keeps them true | — |
| `data-icons` | a CSS selector for icon-font elements that must keep their font and spacing (Font Awesome is already recognised) | — |
| `data-storage` | the `localStorage` key | `okaccess` |

Example: a tab on the right, in your brand colour, in English.

```html
<script async src="/okaccess/okaccess.js"
        data-launcher="tab"
        data-position="bottom-right"
        data-accent="#0a7d5a"
        data-lang="en"></script>
```

### Placing the button or the tab

`data-position` chooses the corner. Two CSS variables, set anywhere in your own stylesheet, move the
launcher from there. They move only the launcher: the panel always opens in the chosen corner.

| Variable | Meaning | Default |
|---|---|---|
| `--okaccess-y` | distance from the bottom edge (or from the top edge with a `top-…` position). No effect on a footer tab, always flush to the bottom edge | `16px` for the button, `50px` for the tab |
| `--okaccess-x` | distance from the side edge. Round button and footer tab: the side tab is always flush to the edge | `16px` for the button, `50px` for the footer tab |

```css
/* Raise the launcher, e.g. above a cookie banner or a chat bubble */
:root { --okaccess-y: 120px; }

/* A tab at mid-height of the screen */
:root { --okaccess-y: calc(50vh - 22px); }

/* Round button further from the corner */
:root { --okaccess-x: 24px; --okaccess-y: 24px; }

/* Different placement on phones */
@media (max-width: 560px) {
  :root { --okaccess-y: 80px; }
}
```

### Open it from your own button

Hide the launcher and mark any element of yours, for example a footer link:

```html
<script async src="/okaccess/okaccess.js" data-launcher="none"></script>
…
<button type="button" data-okaccess-open>Accessibility</button>
```

### JavaScript API

```js
okAccess.open();              // also close(), toggle()
okAccess.set('contrast', true);
okAccess.set('text', 2);      // 0–5 → 100, 115, 130, 150, 175, 200%
okAccess.reset();
okAccess.state;               // e.g. { text: 2, color: 'contrast', motion: 1 }

document.addEventListener('okaccess:change', function (event) {
  console.log(event.detail);  // { option: 'contrast', value: true, state: { … } }
});
```

Option names for `set`: `text`, `spacing`, `font`, `contrast`, `dark`, `gray`, `links`, `motion`,
`cursor`, `guide`. `contrast`, `dark` and `gray` exclude one another.

### Measuring use, on your own terms

okAccess sends nothing anywhere. If you want to know whether your visitors use it, it tells **your page**
and you decide what to do with that:

| Event (on `document`) | When | `event.detail` |
|---|---|---|
| `okaccess:open` | the panel is opened | `{ state }` |
| `okaccess:change` | the visitor changes an option, or resets | `{ option, value, state }` — `option` is one of the names above or `reset`; `value` is `true`/`false`, or `0`–`5` for `text` |

```js
document.addEventListener('okaccess:change', function (event) {
  myAnalytics.track('accessibility', event.detail.option + ':' + event.detail.value);
});
```

Neither event fires for what is applied automatically at page load (saved choices, the system's
reduced-motion preference): only for what the visitor does.

### Animations drawn by your own scripts

No widget can stop an animation that a script of the page draws by itself: a `<canvas>` fed by
`requestAnimationFrame`, a slideshow on a timer, a smooth scroll asked for in JavaScript. The page can
follow the switch instead. okAccess writes the active options on the `<html>` element as words in the
`data-okaccess` attribute, also when they come from a saved choice or from the system's reduced-motion
preference, so the attribute is the one thing to read and to watch:

```js
var root = document.documentElement;

function motionStopped() {
  return (root.getAttribute('data-okaccess') || '').split(' ').indexOf('motion') > -1;
}

function follow() {
  if (motionStopped()) {
    myAnimation.stop();       // draw one still frame, clear the timer
  } else {
    myAnimation.start();
  }
}

new MutationObserver(follow).observe(root, { attributes: true, attributeFilter: ['data-okaccess'] });
follow();
```

For something that happens on a click, reading it at that moment is enough:

```js
window.scrollTo({ top: 0, behavior: motionStopped() ? 'auto' : 'smooth' });
```

## Install on WordPress

1. Download `okaccess-wp.zip` from the [latest release](https://github.com/overallmedia/okAccess/releases/latest).
2. In WordPress go to **Plugins → Add New → Upload Plugin**, choose the zip, then **Activate**.

A tab appears in the bottom-left corner of every page, in the page's language (it follows Polylang
and WPML). In **Settings → okAccess** you choose its position (the four corners, or a tab on the bottom
edge of the screen: footer left, footer right) and its colour; icons and text on the colour turn dark
by themselves when it is a light one. Those two choices are all the plugin stores in your database, and
they are removed when you delete the plugin.

To change the other defaults, add any of these lines to `wp-config.php` (a position or a colour set
here wins over the settings page):

```php
define('OKACCESS_LAUNCHER', 'round');          // tab (default) | round | none
define('OKACCESS_POSITION', 'bottom-right');   // bottom-left (default) | bottom-right | top-left | top-right | footer-left | footer-right
define('OKACCESS_ACCENT', '#0a7d5a');
define('OKACCESS_ACCENT_TEXT', '#fff');         // a dark colour when the accent is light
define('OKACCESS_MEDIA', '.hero, .cover');     // photos set as CSS backgrounds (see "Good to know")
```

Or, from a theme or a snippet, with a filter (handy for per-page or per-language choices):

```php
add_filter('okaccess_options', function (array $options): array {
    $options['position'] = 'bottom-right';
    return $options;
});
```

To move the tab up or down, add the CSS shown in [Placing the button or the tab](#placing-the-button-or-the-tab)
under **Appearance → Customize → Additional CSS**.

To build the zip yourself from this repository: `./utils/pack-wp.sh` (output in `dist/`).

## Good to know

- **Dark theme and what is already dark.** A block with a dark background of its own (a coloured
  band, a dark gradient, a footer, a filled button) keeps its look instead of coming out pale; only
  the light parts of the page are darkened. A logo drawn in dark ink on a transparent ground would
  vanish there, so it gets a white plate (only for images served from the page's own domain).
- **Dark theme and background photos.** Images in `<img>`, `<video>`, `<picture>`, `<canvas>` and
  inline `background-image` styles keep their real colours. So does a large photo set as a `cover` or
  `contain` background by a CSS *class* (page builders such as Divi and Elementor do this), together
  with the text written over it. For any other background picture shown as a negative, list its
  element in `data-media`.
- **Dark theme and embedded frames.** A frame (a payment form, an embedded document) is darkened with
  the page, so its text stays readable. YouTube, Vimeo and map frames keep their real colours.
- **Frames from other sites** (payment forms, social login buttons) are separate documents: their text
  is not enlarged and high contrast does not reach inside them.
- **Text size and rigid layouts.** okAccess enlarges the text; it cannot enlarge a box with a fixed
  height. If text is clipped at 150–200%, the fix is in the page's CSS.
- **Fixed headers.** A header pinned to the top of the screen is kept in one piece: if larger text
  would push its menu onto a second row, over the logo or off the screen, the text of that bar grows less than the
  rest of the page (and keeps its own spacing and a narrower font with those two options). The bars
  are stacked again and the page is pushed down by what they have grown.
- **Stylesheets from other domains** cannot be read by scripts, so font sizes they define in `px` are
  not enlarged.
- **Animated GIFs** are not stopped. Nor are SVG animations inside a file shown through `<img>` or
  `<object>`: only those of an SVG written in the page.
- **Storage and consent.** okAccess stores one small `localStorage` entry holding the visitor's own
  choices, written only when they change an option. It sets no cookies. Storage that is strictly
  needed for a feature the visitor asked for is generally exempt from cookie-consent rules; check your
  own obligations.
- **Browsers.** Built on standard features of current browsers (Shadow DOM, `:is()`, `:focus-visible`).
  Tested in Chrome at phone and desktop widths. Firefox and Safari have not been verified yet:
  reports are welcome.

## Try it

Open [`demo/index.html`](demo/index.html) from disk: a page with fixed-pixel text, a selected state,
an endless animation and a fixed header, made to exercise every option.

## Contributing

Bug reports and pull requests are welcome in the [issues](https://github.com/overallmedia/okAccess/issues).
Please keep the spirit: one file, no dependencies, no network calls, presentation only.

## Licence

[MIT](LICENSE) © [Overall](https://www.overall.it).

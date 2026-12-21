# devanandk.github.io

My portfolio. It is a 3D study where every object is a piece of evidence about how I work:
the commit chart on the monitor, the five-gate marble run, 65 numbered decision records on
the shelf, an orrery of model tiers, and a scale model of the systems I've built.

**Live site:** https://devanandk.github.io

## How it works

- `index.html` is a complete, readable page without JavaScript. With WebGL it becomes the
  room: scrolling moves the camera from one object to the next and each object animates when
  it is in focus. "Plain view" in the top bar switches the 3D off.
- `resume.html` is the résumé as a web page, with a PDF download.
- Day and night lighting follow the system theme and can be switched from the top bar or by
  clicking the lamp.
- Reduced-motion and reduced-data preferences are respected.

Everything is static and served by GitHub Pages (`.nojekyll`). Nothing is loaded from other
domains, and there are no trackers.

## One source of truth

All facts and figures live in `content/profile.json`. The pages, the résumé PDF and the 3D
scene read from it.

```
content/profile.json     facts, figures and text shared by every page
tools/build-site.cjs     writes index.html, resume.html, credits.html and 404.html
tools/build-resume.cjs   writes the résumé (.docx, unpublished) and converts it to PDF
tools/render-stills.cjs  re-renders the room stills and the link preview card from the live scene
assets/js/room.js        the room: renderer, lighting, furniture, camera
assets/js/pieces.js      the set pieces and their animations
assets/js/site.js        scroll position, chapter line, lighting and view switches
assets/css/site.css      one stylesheet for the room, the plain page and the résumé
assets/lib/three.min.js  three.js r188, bundled by tools/three-entry.mjs
```

## Updating

```bash
cd tools
npm install            # first time only
npm run build:site     # after editing content/profile.json or the templates
npm run build:resume   # needs LibreOffice (soffice) for the PDF
npm run build:three    # only when changing the three.js version
```

To preview, serve the folder over HTTP (ES modules do not run from `file://`):

```bash
python3 -m http.server 8765
```

The editable résumé is written to `.local/resume/` and is not published. Only the PDF in
`assets/resume/` is served.

## Credits

three.js (MIT). Chair, plant and surface textures from Poly Haven (CC0). Typefaces Archivo
and Literata (SIL OFL 1.1). Details are in `credits.html`.

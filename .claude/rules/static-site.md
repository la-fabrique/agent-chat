---
paths:
  - "packages/landing/**"
---

# Archétype static-site : site statique sans build

Le package est servi tel quel (HTML, CSS, images) : aucun framework, aucune dépendance, aucune étape de build.

## Règles

- Contenu en anglais, à une exception voulue près : la devise manuscrite du hero, en français, livrée en image (`assets/signature.svg`, aucune police ajoutée). Une seule URL publique, celle de `canonical`, reprise dans les balises Open Graph, le JSON-LD, `robots.txt` et `sitemap.xml`.
- Couleurs et polices : celles de `core-ui/src/theme.css` (palette, Inter, Rajdhani, IBM Plex Mono), recopiées dans `styles.css` et les SVG (aucun import, aucune police externe) ; les mêmes dans `assets/` pour le README.
- `assets/social-preview.png` est le rendu de `assets/social-preview.svg` en 1280×640, avec les polices de `assets/fonts/` ; on modifie le SVG, puis on régénère le PNG, recopié dans `assets/hero.png` à la racine pour le README.
- Toute promesse du site correspond à ce que le code fait aujourd'hui ; le reste va dans la roadmap.
- Aperçu local : `npm run landing:serve` ; publication par GitHub Pages à chaque push sur `main` (`.github/workflows/landing.yml`), qui ajoute `?v=<commit>` au lien de `styles.css` (cache de 10 min de GitHub Pages) : dans `index.html`, le lien reste `href="styles.css"`.

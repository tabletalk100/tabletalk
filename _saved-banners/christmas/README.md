# Christmas home banner — latest version (v20, saved 2026-12-26)

v20 is the most recent: red, Santa's sleigh flies past, then gold "Merry Christmas" writes itself (22 s loop, 720 x 622,
the user's santa-loop-gold-HQ video, unchanged). Poster = its first frame. To restore, follow the steps below with v20
in place of v19 and .hero__vid background #7a0008.

v19 is the one before it: navy night sky, silver "Merry Christmas", Santa's sleigh pulled by a
walking reindeer (7.7 s loop, 1170 px wide). The scene is moved down 108 px from the user's original so the search
bar doesn't cover the lettering.

Earlier versions (only if asked for):
- v18 = same navy design, larger lettering, softer (720 x 622); poster v18
- v17 = red, sleigh, silver lettering, lower trees; poster v17
- v16 = same as v17 with higher trees, sharper (1170 px wide); poster v16
- v11 = blue Santa video without the white flash; v10 = the same with the flash; both use poster v10

Files here are copies; the live ones are in assets/video/ and assets/img/hero/ under the same names.
hero-video.css = older hero video styles from css/screens.css (for reference).

## To restore
1. Copy the video and poster back to assets/ if they are missing.
   If the live site ever served a different file under the same name, use new names
   so Vercel's CDN doesn't serve a stale copy.
2. In js/services/mock/menu-data.js set:

    heroes: [{ video: "assets/video/home-xmas-v19.mp4", poster: "assets/img/hero/home-xmas-poster-v19.jpg" }],

3. In index.html, point the image preload at the same poster.
4. In css/screens.css, .hero__vid background: #2a2d37 for v19 (red v16/v17: #880104; blue v10/v11: #12304f).

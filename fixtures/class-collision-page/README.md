# class-collision-page

A Vite app for the drawn half of the class-collision check (`plumber check --url`). Four pages behind a tiny router.

- Spend and Rules are imported with the app, so both stylesheets load on every page. Spend's unscoped `.vd` (a
  green dot before the text) lands on the Rules page's `.vd` date. Caught on /rules, loaded directly.
- Home and Changelog load on a first visit. Home's `.install` is a 50px well with an inner shadow; the changelog's
  `.log .install` is a plain row. Loaded directly, /changelog is fine; after a click from / the homepage's stylesheet
  stays and the row turns into the well. Caught on /changelog, said as "left from /".

Quiet on purpose: the nav (global), Home's own `.install` on /, Spend's own `.vd` on /spend.

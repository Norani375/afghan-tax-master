# Architecture

- The production UI is the standalone static DAB agency application in root `index.html`, with its official forms and PWA assets under `public/`; the previous React application under `src/` is legacy and is not bundled. This preserves the uploaded application exactly after the user chose a complete replacement.

# Tell web client architecture

Players need to see how an order affects the villages before deciding what evidence to collect. The web client presents the game, lessons and search tools.

## How it works

The frontend builds pages from the lesson material. Client code handles the current interaction and a separate worker runs searches. A local server exposes the built site during development.

## State and failure handling

The browser owns the current interaction. Lesson sources and verified inputs belong to the build. A search result is a suggestion. The game rules determine the effect of an order.

## Source

- [frontend.mjs](frontend.mjs)
- [src/lesson.mjs](src/lesson.mjs)
- [src/search.worker.js](src/search.worker.js)
- [verify-lesson.mjs](verify-lesson.mjs)
- [package.json](package.json)

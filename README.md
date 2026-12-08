<div align="center">

# Schema designer on tldraw

**Edit your database schema on a canvas, and get a migration you can run.**

![tldraw SDK 5.7](https://img.shields.io/badge/tldraw_SDK-5.7-2f6fed)
![React 19](https://img.shields.io/badge/React-19-2f6fed)
![TypeScript 7](https://img.shields.io/badge/TypeScript-7-2f6fed)
![PostgreSQL in the browser](https://img.shields.io/badge/PostgreSQL-in_the_browser-2f6fed)

[Run it](#run-it) · [Try it](#try-it) · [How it works](#how-it-works) · [Tests](#tests) · [Limits](#limits)

</div>

![Stepping through flights, following a foreign key, then drawing a new one and applying it to the database](docs/demo.gif)

Each card on the canvas is a table, and it shows a real row from a PostgreSQL database that runs in your browser tab. There's no backend.

## Features

| Feature | What you get |
|---|---|
| **Lines know their column** | Move a table, or rename and reorder its columns, and each line stays on the right row. Delete the column and its line goes too. |
| **Safe renames** | A renamed column keeps its id, so you get `RENAME COLUMN`. It never turns into a `DROP` and an `ADD`, which would lose the data. |
| **Migrations that run** | The SQL is written while you edit. Apply it, and PostgreSQL checks it against the data. |
| **Live rows** | Click a foreign key to jump to the row it points at. A line turns blue when the two rows on screen belong together. |
| **SQL in and out** | Paste a PostgreSQL schema to draw it, and export it again when you're done. |
| **The tldraw editor** | Notes, drawing, copy and paste, undo and zoom all work on the tables. |

## Run it

You need Node 20.19+ or 22.12+.

```bash
git clone https://github.com/mostafaibrahim18/tldraw-schema-designer.git
cd tldraw-schema-designer
npm install
npm run dev
```

Open the link it prints.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the app |
| `npm test` | Runs the tests |
| `npm run typecheck` | Checks the types |
| `npm run build` | Builds for production into `dist/` |

**License key:** you don't need a tldraw key on localhost. You do need [one in production](https://tldraw.dev/sdk-features/license-key). Set it as `VITE_TLDRAW_LICENSE_KEY` when you build.

**If the SQL parser doesn't load,** your npm setup probably skips install scripts. Run `npm run postinstall` once.

## Try it

The app opens with a made-up airline: 6 tables, 48 flights and almost 10,000 bookings.

| To | Do this |
|---|---|
| Look at another row | Click the arrows on a card. The connected tables follow. |
| Follow a foreign key | Click its blue value, like **Dubai** next to `arrives_at`. |
| Draw a foreign key | Press `C`, then drag from the foreign key column to the column it references. The sample leaves out `flights.aircraft_id` to `aircraft.id`, so you can draw that one. |
| Edit a table | Click it. The panel on the right renames, retypes, reorders, adds and deletes columns. |
| Run your changes | The migration appears at the top left. Click **Apply to database**. |
| Use your own schema | Click **Import** and paste PostgreSQL, with `INSERT` statements if you want rows. [`chinook.sql`](src/sql/samples/chinook.sql) is a bigger one to try. |
| Get the whole schema | Click **Export**. |
| See a map | Use a table with two foreign keys to rows that have a `lat` and a `lng`. |

## How it works

![Component diagram: SQL importer, schema model, tldraw editor, migration builder and PostgreSQL, all in one browser tab, with the data flow numbered from 1 to 7](docs/architecture.png)

A relationship line has a [binding](https://tldraw.dev/sdk-features/bindings) at each end, and each binding stores a column id. The line's position is worked out from that:

![A line with a binding at each end that stores a column id](docs/column-binding.png)

The diagrams are drawn in tldraw. Open [`docs/diagrams.tldr`](docs/diagrams.tldr) to edit them.

### Where to look

Start with [`ColumnBindingUtil.ts`](src/relationship/ColumnBindingUtil.ts). It's 45 lines, and the rest builds on it.

| Path | What's in it |
|---|---|
| [`src/relationship/`](src/relationship) | The column binding, the line, the tool that draws it, and the cleanup when a column is deleted |
| [`src/table/`](src/table) | The table shape, the point on its edge where a column sits, and names for copied tables |
| [`src/map/`](src/map) | The route map, which uses the same column binding |
| [`src/model/`](src/model) | The plain schema model between SQL and the canvas |
| [`src/canvas/`](src/canvas) | Model to canvas, canvas to model, and automatic layout |
| [`src/sql/`](src/sql) | Import, export, migrations and the sample schemas |
| [`src/database/`](src/database) | Starts PostgreSQL, runs migrations, loads rows and follows foreign keys |
| [`src/ui/`](src/ui) | The toolbar, the panels and the dialogs |

### Built with

| Library | Used for |
|---|---|
| [tldraw SDK](https://tldraw.dev) | The canvas, the editor, and the custom shapes and bindings |
| [PGlite](https://pglite.dev) | PostgreSQL compiled to WebAssembly, so it runs in the tab |
| [libpg-query](https://www.npmjs.com/package/libpg-query) | PostgreSQL's own parser, for reading SQL |
| [dagre](https://github.com/dagrejs/dagre) | Automatic layout |

## Tests

```bash
npm test
```

The tests use a real tldraw editor without the UI, and a real PostgreSQL through PGlite. They check that:

- lines follow their columns, and go when their table or column does
- importing, drawing and exporting a schema keeps its tables, columns and foreign keys
- following a foreign key leads to the right row
- a rename that's applied to the database keeps its data
- PostgreSQL refuses a foreign key that the data breaks

## Limits

**Database**
- PostgreSQL only.
- The database lives in the tab and resets when you refresh. It isn't connected to your own.
- If PGlite can't run your SQL, you get the diagram without rows. [Pagila](https://github.com/devrimgunduz/pagila)'s dump is one example.

**Import and export**
- Composite foreign keys are skipped, and listed under the **Import** button.
- Defaults, identity columns, checks, indexes, multi-column `UNIQUE` and `ON DELETE` rules aren't imported, so a full export leaves them out. Migrations only touch what you changed, so your database keeps them.
- Custom types and schemas are kept by name, but the export doesn't create them.

**Editing**
- One page per document.
- You can only draw a foreign key between types of the same kind, like `integer` to `bigint`.
- Changing the type of a column that a foreign key uses can fail if the types stop matching. A migration runs in one transaction, so a failure changes nothing.
- Importing a schema clears the undo history.
- If you undo a deleted column after applying it, the column can come back, but its data can't.

> [!IMPORTANT]
> To change your own database, copy the migration, read it, and try it on a copy first.

## Credits

- The column binding adapts the port bindings in tldraw's [Workflow starter kit](https://tldraw.dev/starter-kits/workflow).
- `chinook.sql` comes from the [Chinook Database](https://github.com/lerocha/chinook-database) by Luis Rocha, under [its license](src/sql/samples/chinook-LICENSE.md).
- The map is made from [Natural Earth](https://www.naturalearthdata.com), which is public domain.
- The airline and its passengers are made up.

# Schema designer on tldraw

A database schema designer built on the [tldraw SDK](https://tldraw.dev). Each card on the canvas is a table, and it shows a real row from a PostgreSQL database that runs in your browser tab.

![Stepping through flights, following a foreign key, then drawing a new one and applying it to the database](docs/demo.gif)

- **Lines know their column.** Move a table, resize it, rename or reorder its columns, and each line stays on the right row. Delete the column and its line goes too.
- **Follow the data.** Click a foreign key to jump to the row it points at. A line turns blue when the two rows on screen belong together.
- **Changes run for real.** Edit the canvas and the migration is written while you work. Apply it, and PostgreSQL checks it against the data.
- **Renames are safe.** A column keeps its id when you rename it, so you get `RENAME COLUMN`. It never turns into a `DROP` and an `ADD`, which would lose the data.

## Run it

You need Node 20.19+ or 22.12+.

```bash
git clone https://github.com/mostafaibrahim18/tldraw-schema-designer.git
cd tldraw-schema-designer
npm install
npm run dev
```

Open the link it prints. There's no backend, and you don't need a tldraw license key on localhost. You do need [one in production](https://tldraw.dev/sdk-features/license-key). Set it as `VITE_TLDRAW_LICENSE_KEY` when you build.

If the SQL parser doesn't load, your npm setup probably skips install scripts. Run `npm run postinstall` once.

## Try it

| To | Do this |
|---|---|
| Look at another row | Click the arrows on a card. The connected tables follow. |
| Follow a foreign key | Click its blue value, like **Dubai** next to `arrives_at`. |
| Draw a foreign key | Press `C`, then drag from the foreign key column to the column it references. The sample leaves out `flights.aircraft_id` to `aircraft.id`, so you can draw that one. |
| Edit a table | Click it. The panel on the right renames, retypes, reorders, adds and deletes columns. |
| Run your changes | The migration appears at the top left. Click **Apply to database**. |
| Use your own schema | Click **Import** and paste PostgreSQL, with `INSERT` statements if you want rows. [`chinook.sql`](src/sql/samples/chinook.sql) is a bigger one to try. |
| Get the whole schema | Click **Export**. |

A table with two foreign keys to rows that have a `lat` and a `lng` gets a map.

## How it works

![Component diagram: SQL importer, schema model, tldraw editor, migration builder and PostgreSQL, all in one browser tab](docs/architecture.png)

A line has a binding for each end, and each binding stores a column id. The line's position is worked out from that:

![A line with a binding at each end that stores a column id](docs/column-binding.png)

| File | What it does |
|---|---|
| [`src/relationship/ColumnBindingUtil.ts`](src/relationship/ColumnBindingUtil.ts) | Ties one end of a line to one column id. Start here. |
| [`src/relationship/RelationshipShapeUtil.tsx`](src/relationship/RelationshipShapeUtil.tsx) | Works out the line from its two bindings |
| [`src/relationship/RelationshipTool.ts`](src/relationship/RelationshipTool.ts) | Draws a relationship from column to column |
| [`src/relationship/cleanup.ts`](src/relationship/cleanup.ts) | Removes a line when its column is deleted |
| [`src/table/`](src/table) | The table shape, the point on its edge where a column sits, and names for copied tables |
| [`src/database/database.ts`](src/database/database.ts) | Starts PostgreSQL in the tab, runs migrations and loads rows |
| [`src/database/records.ts`](src/database/records.ts) | Follows bindings from one row to another |
| [`src/map/`](src/map) | The route map, which uses the same column binding |
| [`src/model/schema.ts`](src/model/schema.ts) | The plain model between SQL and the canvas |
| [`src/canvas/`](src/canvas) | Model to canvas, canvas to model, automatic layout, and the schema migrations start from |
| [`src/sql/`](src/sql) | Import, export, migrations and the sample schemas |

The importer uses [libpg-query](https://www.npmjs.com/package/libpg-query), which is PostgreSQL's own parser compiled to WebAssembly. `npm install` copies its `.wasm` file into `public/`. The database is [PGlite](https://pglite.dev), a full PostgreSQL compiled to WebAssembly.

## Tests

```bash
npm test
```

The tests run a real tldraw editor without the UI, and a real PostgreSQL through [PGlite](https://pglite.dev). They check that lines follow their columns, that the round trip keeps every table, column and foreign key, and that a foreign key leads to the right row. They also apply migrations: one renames a column and checks that its data is still there, and another draws a foreign key that the data breaks and checks that PostgreSQL refuses it.

## Limits

- PostgreSQL only, and one page per document.
- Foreign keys use one column, and you can only draw one between types of the same kind, like `integer` to `bigint`. Composite foreign keys are skipped and listed under the **Import** button.
- Defaults, identity columns, checks, indexes, multi-column `UNIQUE` and `ON DELETE` rules aren't imported, so they won't be in a full export. Migrations only touch what you changed, so your database keeps them.
- The database lives in the tab and resets when you refresh. It isn't connected to your own database.
- If PGlite can't run your SQL, you get the diagram without rows. Pagila's dump is one example.
- Importing a schema clears the undo history.
- If you undo a deleted column after applying it, the column can come back, but its data can't.
- Custom types and schemas are kept by name, but the export doesn't create them.
- Changing the type of a column that a foreign key uses can fail if the types stop matching. A migration runs in one transaction, so a failure changes nothing.

To change your own database, copy the migration, read it, and try it on a copy first.

## Credits

The column binding adapts the port bindings in tldraw's [Workflow starter kit](https://tldraw.dev/starter-kits/workflow). The sample in `chinook.sql` comes from the [Chinook Database](https://github.com/lerocha/chinook-database) by Luis Rocha, under [its license](src/sql/samples/chinook-LICENSE.md). The map is made from [Natural Earth](https://www.naturalearthdata.com), which is public domain. The airline and its passengers are made up.

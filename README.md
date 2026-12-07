# Schema designer on tldraw

A database schema designer built on the [tldraw SDK](https://tldraw.dev). Paste PostgreSQL, get a canvas of tables, edit it, and the migration for your change is written while you work.

![Renaming a column and drawing a foreign key while the migration is written](docs/demo.gif)

- **Lines know their column.** Move a table, resize it, rename or reorder its columns, and each line stays on the right row. Delete the column and its line goes too.
- **Renames are safe.** A column keeps its id when you rename it, so you get `RENAME COLUMN`. It never turns into a `DROP` and an `ADD`, which would lose the data.
- **SQL in, SQL out.** Export only your changes as a migration, or the whole schema.

## Run it

You need Node 20.19+ or 22.12+.

```bash
git clone https://github.com/mostafaibrahim18/tldraw-schema-designer.git
cd tldraw-schema-designer
npm install
npm run dev
```

Open the link it prints and click **Draw schema**. There's no backend, and you don't need a tldraw license key on localhost. You do need one in production: see [license keys](https://tldraw.dev/sdk-features/license-key).

If the SQL parser doesn't load, your npm setup probably skips install scripts. Run `npm run postinstall` once.

## Try it

| To | Do this |
|---|---|
| Draw a foreign key | Press `C`, then drag from the foreign key column to the column it references. Columns PostgreSQL wouldn't accept fade out. |
| Edit a table | Click it. The panel on the right renames, retypes, reorders, adds and deletes columns. |
| Get the migration | It's on the left and updates as you edit. Changes that delete data are listed under it. |
| Start the next migration | Run the current one on your database, then click **Mark as applied**. |
| Export the whole schema | Click **Export SQL**. |
| Use a bigger schema | Paste in [`chinook.sql`](src/sql/samples/chinook.sql), a sample database with 11 tables, or your own. |

## How it works

![SQL is imported into a model, drawn in the tldraw editor, then read back as a migration or full SQL](docs/architecture.png)

A normal tldraw arrow remembers a spot on the table. Our line remembers the column, and its position is worked out from that:

![An arrow binding stores a position on the table, our binding stores a column id](docs/column-binding.png)

| File | What it does |
|---|---|
| [`src/relationship/ColumnBindingUtil.ts`](src/relationship/ColumnBindingUtil.ts) | Ties one end of a line to one column id. Start here. |
| [`src/relationship/RelationshipShapeUtil.tsx`](src/relationship/RelationshipShapeUtil.tsx) | Works out the line from its two bindings |
| [`src/relationship/RelationshipTool.ts`](src/relationship/RelationshipTool.ts) | Draws a relationship from column to column |
| [`src/relationship/cleanup.ts`](src/relationship/cleanup.ts) | Removes a line when its column is deleted |
| [`src/table/TableShapeUtil.tsx`](src/table/TableShapeUtil.tsx) | The table shape |
| [`src/table/columnPosition.ts`](src/table/columnPosition.ts) | Turns a column id into a point on the table's edge |
| [`src/model/schema.ts`](src/model/schema.ts) | The plain model between SQL and the canvas |
| [`src/canvas/`](src/canvas) | Model to canvas, canvas to model, automatic layout, and the schema migrations start from |
| [`src/sql/createMigration.ts`](src/sql/createMigration.ts) | Compares two schemas by id and writes the migration |
| [`src/sql/`](src/sql) | Import, export and the sample schemas |

The importer uses [libpg-query](https://www.npmjs.com/package/libpg-query), which is PostgreSQL's own parser compiled to WebAssembly. `npm install` copies its `.wasm` file into `public/`.

## Tests

```bash
npm test
```

The tests run a real tldraw editor without the UI, and a real PostgreSQL through [PGlite](https://pglite.dev). They check that lines follow their columns, that the round trip keeps every table, column and foreign key, and that migrations run. One test renames a column and checks that its data is still there.

## Limits

- PostgreSQL only.
- Foreign keys use one column. Composite foreign keys are skipped and listed under the buttons.
- Defaults, identity columns, checks, indexes, multi-column `UNIQUE` and `ON DELETE` rules aren't imported, so they won't be in a full export. Migrations only touch what you changed, so your database keeps them.
- Custom types and schemas are kept by name, but the export doesn't create them.
- Changing the type of a column that a foreign key uses can fail if the types stop matching. A migration runs in one transaction, so a failure changes nothing.

Read a migration before you run it, and try it on a copy of your database first.

## Credits

The column binding adapts the port bindings in tldraw's [Workflow starter kit](https://tldraw.dev/starter-kits/workflow). The sample in `chinook.sql` comes from the [Chinook Database](https://github.com/lerocha/chinook-database) by Luis Rocha, under [its license](src/sql/samples/chinook-LICENSE.md).

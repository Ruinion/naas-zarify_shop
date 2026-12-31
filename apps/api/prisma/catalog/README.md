# Catalog sheet

`catalog-b2b-v2.csv` is the owner's category tree, exported as-is from the
project materials (semicolon-separated, UTF-8). It drives:

- production, through `src/cli/import-catalog.ts` (see `deploy/prod/README.md`,
  "Catalog sheet");
- development databases, through `prisma/seed-catalog.ts`, which also adds demo
  products.

## Columns the import reads

| Column | Meaning |
|---|---|
| `Код` | `NN.NN` for a subcategory, `NN.NN.NN` for a type. The first two digits are the top-level category; the last pair is the position among siblings. It is the node's identity: never reuse or renumber a code for a different thing. |
| `Уровень 1` / `2` / `3` | Russian names. Level 3 stays empty on a subcategory row. |
| `Имя файла фото` | The photo for that node, e.g. `01-01-02_zhenskaya-verhnyaya-odezhda-puhoviki.jpg`. |

The other columns (source, photo subject, colour, generation prompt) are for
making the photos and are ignored by the import.

## Rules

- A top-level category has no row of its own; it is named by its children's
  `Уровень 1`.
- Types only exist under subcategories. A subcategory with no type rows (Туники,
  Джинсы…) gets one type of its own name, coded `NN.NN.00`, so products can be
  added to it; the apps open such a subcategory straight into its products.
  The `.00` codes are reserved for this.
- Re-importing applies renamed and reordered rows in place and adds new ones.
  Nothing is deleted: a row removed from the sheet stays in the shop until it
  is deleted in the admin panel. Categories made in the admin panel have no
  code and are never touched.
- The sheet wins for every node it codes: a full import brings back a node
  deleted in the admin panel and reverts a rename made there. Edit names and
  order here, and remove a node from the sheet before deleting it in the
  admin panel.
- If a subcategory that had a generated `.00` type gets real types in a later
  sheet, the import warns: move the products off the `.00` type and delete it
  in the admin panel.

## Photos

Upload the generated photos, named exactly as in `Имя файла фото`, to the
`catalog/` folder of the media bucket, then run the import with `photos`
(`--photos-only`): it only attaches photos and changes nothing else. A node
gets its photo only once the file is there, and an icon a manager uploaded in
the admin panel is never replaced.

## A new version of the sheet

Replace the CSV (or add `catalog-b2b-v3.csv` and update `DEFAULT_CATALOG_CSV`
in `src/cli/import-catalog.ts` and the path in `prisma/seed-catalog.ts`), run
the API tests (`src/common/catalog/catalog-csv.spec.ts` pins the node counts),
and import with `dry-run` first.

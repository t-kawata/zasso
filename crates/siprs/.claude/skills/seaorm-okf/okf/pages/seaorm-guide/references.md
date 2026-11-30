---
type: "Page"
title: "References"
description: "References"
sources: 
  - resource: "sources/seaorm-guide.md"
    id: "seaorm-guide-21"
    title: "References"
generated: 
  by: "build-okf-skill"
  at: "2026-11-30"
verified: 
  - by: "machine"
    at: "2026-11-30"
status: "stable"
stale_after: "2027-11-30"
x-content-sha256: "655a0680ecdeb33b414a78a633e7f8aed24104285576c395710d4e358d920a90"
x-requires: [pages/seaorm-guide/review-gates]
x-source-alias: "sources/seaorm-guide.md"
x-source-span: "962-1019"
x-topic: "seaorm-guide"
---
## References

1. [Blog | SeaQL](https://www.sea-ql.org/blog/) - SeaORM 2.0 is now stable. It arrives after 43 release candidates, and it is the largest release in t...

2. [sea-orm 2.0.4 - Docs.rs](https://docs.rs/crate/sea-orm/latest) - See full list on docs.rs

3. [Transaction | SeaORM An async & dynamic ORM for Rust - SeaQL](https://www.sea-ql.org/SeaORM/docs/advanced-query/transaction/) - A transaction is a group of SQL statements executed with ACID guarantee. There are two transaction A...

4. [Column Types | SeaORM 🐚 An async & dynamic ORM for ...](https://www.sea-ql.org/SeaORM/docs/generate-entity/column-types/) - The column type will be derived automatically with the following mapping. ... The type mappings of M...

5. [ActiveEnum | SeaORM An async & dynamic ORM for Rust - SeaQL](https://www.sea-ql.org/SeaORM/docs/generate-entity/enumeration/) - You can use Rust enums in models where the values are mapped to a database string, integer or native...

6. [Entity First Workflow | SeaORM 🐚 An async & dynamic ...](https://www.sea-ql.org/SeaORM/docs/generate-entity/entity-first/) - The second feature, schema-sync , compares the in‑memory entity definitions with the live database s...

7. [sea-orm/changelog/2.0.0-rc.42.md at master](https://github.com/SeaQL/sea-orm/blob/master/changelog/2.0.0-rc.42.md) - SchemaBuilder::sync() logs a warning when a live column's type diverges from the entity definition i...

8. [Database & Async Runtime | SeaORM 🐚 An ...](https://www.sea-ql.org/SeaORM/docs/install-and-config/database-and-async-runtime/) - schema-sync - enable SchemaBuilder for Entity-first workflow. with-chrono - support chrono types; wi...

9. [Setting Up Migration | SeaORM 🐚 An async & dynamic ...](https://www.sea-ql.org/SeaORM/docs/migration/setting-up-migration/) - SeaORM provides a powerful migration system that lets you create tables, modify schemas, and seed da...

10. ["The connection string ... has no supporting driver" · SeaQL sea-orm · Discussion #514](https://github.com/SeaQL/sea-orm/discussions/514) - Hey there, I've had a lot of experience using ORM's in Javascript, this is my first step into it wit...

11. [Entity Format | SeaORM 🐚 An async & dynamic ORM for Rust](https://www.sea-ql.org/SeaORM/docs/generate-entity/entity-format/) - Entity​. The DeriveEntityModel macro does all the heavy lifting of defining an Entity with associati...

12. [sea_orm::entity - Rust - Docs.rs](https://docs.rs/sea-orm/latest/sea_orm/entity/index.html) - Entity files are usually generated for you with sea-orm-cli against an existing database. See the cr...

13. [Create Index | SeaORM 🐚 An async & dynamic ORM for Rust](https://www.sea-ql.org/SeaORM/docs/schema-statement/create-index/) - You can create indices from entities using Schema::createindexfromentity, or construct IndexCreateSt...

14. [One to Many | SeaORM 🐚 An async & dynamic ORM for Rust](https://www.sea-ql.org/SeaORM/docs/relation/one-to-many/) - Defining the Relation​. This is almost identical to defining a one-to-one relation; the only differe...

15. [Announcing SeaORM 2.0 | SeaQL](https://www.sea-ql.org/blog/2026-07-27-sea-orm-2.0/) - SeaORM was first introduced in 2021 as an async ORM for Rust, built on top of SeaQuery. 1.0 landed i...

16. [One to One | SeaORM An async & dynamic ORM for Rust - SeaQL](https://www.sea-ql.org/SeaORM/docs/relation/one-to-one/) - Our stickers are made with a premium water-resistant vinyl with a unique matte finish.

17. [Many to Many | SeaORM 🐚 An async & dynamic ORM for ...](https://www.sea-ql.org/SeaORM/docs/relation/many-to-many/) - A many-to-many relation is formed by three tables, where two tables are related via a junction table...

18. [Writing Migration | SeaORM An async & dynamic ORM for Rust](https://www.sea-ql.org/SeaORM/docs/migration/writing-migration/) - In this chapter we will illustrate a schema first approach: you write migrations first and then gene...

19. [Database Connection | SeaORM 🐚 An async & dynamic ...](https://www.sea-ql.org/SeaORM/docs/install-and-config/connection/) - Entity First Workflow · Basic CRUD · Basic Schema · Select · ActiveModel ... protocol can be mysql: ...

20. [Insert | SeaORM 🐚 An async & dynamic ORM for Rust](https://www.sea-ql.org/SeaORM/docs/basic-crud/insert/) - Insert an active model and get back a fresh Model . Its value is retrieved from database, so any aut...

21. [Update | SeaORM 🐚 An async & dynamic ORM for Rust](https://www.sea-ql.org/SeaORM/docs/basic-crud/update/) - You will get a Model from find result. If you want to save the model back into the database, you nee...

22. [Delete | SeaORM 🐚 An async & dynamic ORM for Rust](https://www.sea-ql.org/SeaORM/docs/basic-crud/delete/) - Delete. Version: 2.0.x. On this page. Delete. Delete One​. Find a Model from the database, then dele...

23. [Select | SeaORM 🐚 An async & dynamic ORM for Rust](https://www.sea-ql.org/SeaORM/docs/basic-crud/select/) - Once you have defined the entity, you are ready to retrieve data from the database. Each row of data...

24. [Save | SeaORM 🐚 An async & dynamic ORM for Rust](https://www.sea-ql.org/SeaORM/docs/basic-crud/save/) - This is a helper method to save (insert / update) ActiveModel into the database.

25. [Entity Loader | SeaORM 🐚 An async & dynamic ORM for Rust](https://www.sea-ql.org/SeaORM/docs/relation/entity-loader/) - The Entity Loader uses join and data loader strategies for different relation types, eliminating the...

26. [Model Loader | SeaORM An async & dynamic ORM for Rust - SeaQL](https://www.sea-ql.org/SeaORM/docs/relation/model-loader/) - The LoaderTrait provides an API to load related entities in batches.

27. [Error Handling | SeaORM 🐚 An async & dynamic ORM for ...](https://www.sea-ql.org/SeaORM/docs/advanced-query/error-handling/) - Error Variants Added in 2.0​. Since 2.0.0. SeaORM 2.0 replaced several panics with proper error vari...

28. [Raw SQL | SeaORM 🐚 An async & dynamic ORM for Rust](https://www.sea-ql.org/SeaORM/docs/basic-crud/raw-sql/) - Insert · Update · Save · Delete · JSON · Raw SQL · Custom Active Model ... Raw SQL. Since 2.0.0. A n...

[^seaorm-guide-21]

[^seaorm-guide-21]: References — sources/seaorm-guide.md, lines 962-1019.


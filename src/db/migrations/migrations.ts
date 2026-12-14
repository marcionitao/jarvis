// src/db/migrations/migrations.ts
// Aggregator de migrações para o migrator do expo-sqlite.
// O expo-sqlite não aceita `migrationsFolder` — exige um objecto { journal, migrations }.
// Os ficheiros .sql e meta/_journal.json são gerados por `drizzle-kit generate`.

import m0000 from './0000_abnormal_morlocks.sql';
import m0001 from './0001_convert_due_date_to_yyyymmdd.sql';
import m0002 from './0002_brown_sir_ram.sql';
import m0003 from './0003_wandering_bloodstrike.sql';
import journal from './meta/_journal.json';

export default {
  journal,
  migrations: {
    m0000,
    m0001,
    m0002,
    m0003,
  },
};

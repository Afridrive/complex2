import type { Knex } from 'knex';
import * as m001 from '../migrations/0001_initial_schema.ts';
import * as m002 from '../migrations/0002_plan_feature_flags.ts';
import * as m003 from '../migrations/0003_hotel_pms.ts';
import * as m004 from '../migrations/0004_hotel_finance.ts';
import * as m005 from '../migrations/0005_hotel_settings.ts';
import * as m006 from '../migrations/0006_hotel_suite.ts';
import * as m007 from '../migrations/0007_hotel_restaurant_bridge.ts';
import * as m008 from '../migrations/0008_intercompany_complex.ts';
import * as m009 from '../migrations/0009_room_charge_signature.ts';

export const STATIC_MIGRATIONS: Record<string, Knex.Migration> = {
  '0001_initial_schema.ts': m001,
  '0002_plan_feature_flags.ts': m002,
  '0003_hotel_pms.ts': m003,
  '0004_hotel_finance.ts': m004,
  '0005_hotel_settings.ts': m005,
  '0006_hotel_suite.ts': m006,
  '0007_hotel_restaurant_bridge.ts': m007,
  '0008_intercompany_complex.ts': m008,
  '0009_room_charge_signature.ts': m009,
};

const MIGRATION_NAMES = Object.keys(STATIC_MIGRATIONS).sort();

export const staticMigrationSource: Knex.MigrationSource<string> = {
  getMigrations(): Promise<string[]> {
    return Promise.resolve(MIGRATION_NAMES);
  },
  getMigrationName(migration: string): string {
    return migration;
  },
  getMigration(migration: string): Promise<Knex.Migration> {
    const mod = STATIC_MIGRATIONS[migration];
    if (!mod) {
      return Promise.reject(new Error(`Migration introuvable: ${migration}`));
    }
    return Promise.resolve(mod);
  },
};

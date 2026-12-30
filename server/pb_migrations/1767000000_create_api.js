/// <reference path="../pb_data/types.d.ts" />

// The API for people's own programs (server/API.md). Unlike vaults, `api_data` is readable:
// it only holds the kinds of data a person picked in the app, and goes when they turn it off.
// `api_keys` holds a SHA-256 hash of each key, never the key.
const SCOPES = ['medicines', 'doses', 'readings', 'mood', 'nights'];

migrate(
  (app) => {
    const own = 'owner = @request.auth.id';
    const canCreate = "@request.auth.id != '' && owner = @request.auth.id";
    const owner = { name: 'owner', type: 'relation', required: true, maxSelect: 1, collectionId: '_pb_users_auth_', cascadeDelete: true };
    app.save(
      new Collection({
        type: 'base',
        name: 'api_data',
        listRule: own,
        viewRule: own,
        createRule: canCreate,
        updateRule: `${own} && @request.body.owner:isset = false && @request.body.scope:isset = false && @request.body.month:isset = false`,
        deleteRule: own,
        fields: [
          owner,
          { name: 'scope', type: 'select', required: true, maxSelect: 1, values: SCOPES },
          // "2026-12", or empty for the list of medicines.
          { name: 'month', type: 'text', pattern: '^([0-9]{4}-[0-9]{2})?$' },
          { name: 'rows', type: 'json', maxSize: 2000000 },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: ['CREATE UNIQUE INDEX idx_api_data_month ON api_data (owner, scope, month)'],
      }),
    );
    app.save(
      new Collection({
        type: 'base',
        name: 'api_keys',
        listRule: own,
        viewRule: own,
        createRule: canCreate,
        // A key can't be changed, only deleted.
        updateRule: null,
        deleteRule: own,
        fields: [
          owner,
          { name: 'name', type: 'text', required: true, max: 60 },
          { name: 'preview', type: 'text', required: true, max: 20 },
          { name: 'key_hash', type: 'text', required: true, pattern: '^[0-9a-f]{64}$' },
          { name: 'scopes', type: 'select', required: true, maxSelect: SCOPES.length, values: SCOPES },
          { name: 'expires', type: 'date' },
          { name: 'last_used', type: 'date' },
          // Requests counted in the current minute, for the rate limit.
          { name: 'window_start', type: 'number', hidden: true },
          { name: 'window_count', type: 'number', hidden: true },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        ],
        indexes: ['CREATE UNIQUE INDEX idx_api_keys_hash ON api_keys (key_hash)', 'CREATE INDEX idx_api_keys_owner ON api_keys (owner)'],
      }),
    );
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId('api_keys'));
    app.delete(app.findCollectionByNameOrId('api_data'));
  },
);

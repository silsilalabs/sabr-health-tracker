/// <reference path="../pb_data/types.d.ts" />

// The API for people's own programs. See server/API.md. The work is in sabr_api.js, because
// PocketBase runs each handler on its own, without this file's other code.
routerAdd('GET', '/api/sabr/v1/{what}', (e) => require(`${__hooks}/sabr_api.js`).answer(e));

// Keeps a shared server fair.
onRecordCreateRequest((e) => {
  const owner = e.auth ? e.auth.id : '';
  if (owner && e.app.countRecords('api_keys', $dbx.hashExp({ owner })) >= 10) {
    throw new BadRequestError('You can have up to 10 keys. Turn one off first.');
  }
  e.next();
}, 'api_keys');

// 4 kinds of 13 months, and the medicines, with room to spare around the turn of a month.
onRecordCreateRequest((e) => {
  const owner = e.auth ? e.auth.id : '';
  if (owner && e.app.countRecords('api_data', $dbx.hashExp({ owner })) >= 80) {
    throw new BadRequestError('This account already has the most API data a server allows.');
  }
  e.next();
}, 'api_data');

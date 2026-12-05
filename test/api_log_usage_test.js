require('dotenv').config();

process.env.NODE_ENV = 'test';

const { randomBytes } = require('crypto');
const { expect } = require('chai');
const chai = require('chai');
const db = require('../db');
const server = require('../server');

describe('Log Usage', () => {
  const ipAddress = '2001:db8::' + randomBytes(2).toString('hex') + ':' + randomBytes(2).toString('hex');

  afterEach(async () => {
    if (db) await db.execute('DELETE FROM usage_log WHERE ip_address = ?', [ipAddress]);
  });

  async function postAndRead(body) {
    const res = await chai.request.execute(server)
      .post('/api/v1/usage_log')
      .set('X-Forwarded-For', ipAddress)
      .send(body);
    expect(res).to.have.status(200);
    const [rows] = await db.execute(
      "SELECT note, action, event_value, DATE_FORMAT(event_datetime, '%Y-%m-%dT%H:%i:%s') AS event_datetime, event_label FROM usage_log WHERE ip_address = ?",
      [ipAddress]
    );
    expect(rows).to.have.length(1);
    expect(JSON.parse(rows[0].note)).to.deep.equal(body);
    return rows[0];
  }

  it('stores event text and parses the supplied timestamp', async () => {
    const body = {
      action: "Engineer's note",
      note: {
        event_value: 12,
        event_datetime: '2025-04-03T15:04:05.000Z',
        event_label: "Designer's path C:\\models\nMetric µ"
      }
    };
    const row = await postAndRead(body);
    expect(row).to.include({
      action: body.action,
      event_value: body.note.event_value,
      event_datetime: '2025-04-03T15:04:05',
      event_label: body.note.event_label
    });
  });

  it('accepts a plain note and stores NULL for an omitted timestamp', async () => {
    const row = await postAndRead({ note: 'test' });
    expect(row).to.include({
      action: '',
      event_value: 0,
      event_datetime: null,
      event_label: ''
    });
  });
});

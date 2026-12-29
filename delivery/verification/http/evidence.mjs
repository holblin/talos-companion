import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { server, stop, request, login, passphrase, s3 } from "./helpers.mjs";

test(
  "snapshot ages, retrieved bytes and scheduled transfer failure survive a restart",
  { timeout: 300000 },
  async () => {
    const data = await mkdtemp(join(tmpdir(), "companion-evidence-"));
    const port = 18797;
    let instance;
    try {
      instance = await server(port, data);
      assert.equal(
        (
          await request(port, "/api/setup", {
            setup: true,
            body: {
              name: "Admin",
              email: "admin@example.com",
              password: "a very secure password",
              backup_passphrase_confirmation: passphrase,
            },
          })
        ).status,
        200,
      );
      let cookie = await login(port);
      const path = "/api/recovery/evidence";
      const get = async () => (await request(port, path, { cookie })).json();
      const post = async (url, body) => {
        const res = await request(port, url, { cookie, body });
        assert.equal(res.status, 200, await res.clone().text());
        return res.json();
      };
      assert.equal((await request(port, path)).status, 401);
      const threshold = { action: "threshold", hours: 2 };
      assert.equal(
        (
          await request(port, path, {
            cookie,
            origin: "https://other.test",
            body: threshold,
          })
        ).status,
        400,
      );
      assert.equal(
        (
          await request(port, path, {
            cookie,
            body: { ...threshold, hours: 0 },
          })
        ).status,
        400,
      );
      await post(path, threshold);
      const settings = await (
        await request(port, "/api/overview", { cookie })
      ).json();
      const current = Math.floor(Date.now() / 1000);
      const clusters = {
        "aaaaaaaa-1111-4111-8111-111111111111": current - 86400,
        "bbbbbbbb-1111-4111-8111-111111111111": current,
      };
      for (const [id, time] of Object.entries(clusters)) {
        const key =
          "/omni/" +
          id +
          "/" +
          (2n ** 64n - BigInt(time)).toString(16).toUpperCase() +
          ".snapshot";
        assert.equal(
          (await s3(port, settings, "PUT", key, "snapshot")).status,
          200,
        );
      }
      let report = await get();
      assert.deepEqual(report.snapshots, clusters);
      assert.equal(Object.keys(report.evidence.received).length, 2);
      assert.equal(report.inventory.length, 2);
      const item = report.inventory[0];
      assert.equal(item.bytes, 8);
      assert.equal(item.time, clusters[item.cluster]);
      assert.deepEqual(item.copies, []);
      await post(path, { action: "name", cluster: item.cluster, name: "lab" });
      const plan = "/api/backup-plan";
      const run = "/api/backup-run";
      const status = async () => (await request(port, plan, { cookie })).json();
      assert.equal((await request(port, plan)).status, 401);
      assert.equal(
        (
          await request(port, run, {
            cookie,
            origin: "https://other.test",
            body: {},
          })
        ).status,
        400,
      );
      const config = {
        clusters: false,
        host: false,
        downtime_approved: false,
        target: "",
        key: "",
      };
      assert.equal(
        (await request(port, plan, { cookie, body: { ...config, host: true } }))
          .status,
        400,
      );
      await mkdir(join(data, "connections"), { recursive: true });
      const target = "https://omni.example.test";
      const originFile = join(data, "connections", "settings.json");
      await writeFile(originFile, JSON.stringify({ omni_origin: target }));
      const key = "test-only-omni-credential";
      await post(plan, { ...config, clusters: true, target, key });
      assert.equal((await status()).clusters, true);
      assert.ok(!JSON.stringify(await status()).includes(key));
      assert.ok(
        !(await readFile(join(data, "backup-plan.json"), "utf8")).includes(key),
      );
      await writeFile(
        originFile,
        JSON.stringify({ omni_origin: "https://changed.example.test" }),
      );
      assert.equal((await status()).needs_key, true);
      const finish = async () => {
        for (let i = 0; i < 600; i++) {
          const state = (await status()).status;
          if (state && !state.running) return state;
          await delay(200);
        }
        assert.fail("Backup did not finish");
      };
      await post(run, {});
      assert.match((await finish()).error, /Address changed/);
      await post(plan, config);
      assert.equal((await status()).clusters, false);
      await post(run, {});
      assert.equal(
        (await request(port, run, { cookie, body: {} })).status,
        400,
      );
      const done = await finish();
      assert.equal(done.phase, "Backup complete");
      assert.equal(
        (await get()).evidence.history[done.name].snapshots.length,
        2,
      );
      const mounted = () => post("/api/backups", { destination: "mounted" });
      const first = await mounted();
      assert.equal(first.warning, null);
      report = await get();
      assert.equal(report.evidence.names[item.cluster], "lab");
      assert.equal(report.evidence.history[first.name].copied, "mounted");
      assert.deepEqual(report.inventory[0].copies.sort(), ["local", "mounted"]);
      const readback = async (bytes) => {
        const form = new FormData();
        form.append("mounted", new Blob([bytes]), first.name);
        return request(port, "/api/recovery/readback", { cookie, body: form });
      };
      const bytes = await readFile(join(data, "mounted", first.name));
      assert.equal((await readback(bytes)).status, 200);
      bytes[0] ^= 1;
      assert.equal((await readback(bytes)).status, 400);
      await rename(join(data, "mounted"), join(data, "offline"));
      const schedule = {
        ...settings.settings.schedule,
        enabled: true,
        interval_seconds: 60,
        destination: "mounted",
      };
      await post("/api/settings", { ...settings.settings, schedule });
      const deadline = Date.now() + 155000;
      do {
        await delay(1000);
        report = await get();
      } while (
        !report.evidence.outcomes.mounted.warning?.includes("failed") &&
        Date.now() < deadline
      );
      assert.match(report.evidence.outcomes.mounted.warning, /failed/);
      await post("/api/settings", {
        ...settings.settings,
        schedule: { ...schedule, enabled: false },
      });
      await stop(instance.child);
      instance = await server(port, data);
      cookie = await login(port);
      report = await get();
      const { local, mounted: remote } = report.evidence.outcomes;
      assert.equal(report.evidence.max_age_hours, 2);
      assert.equal(remote.scheduled, true);
      assert.match(remote.warning, /failed/);
      assert.equal(remote.completed.name, first.name);
      assert.ok(remote.completed.read_at);
      assert.notEqual(local.completed.name, first.name);
      assert.deepEqual(local.completed.snapshots, clusters);
      const download = await request(
        port,
        "/api/backups/" + local.completed.name,
        { cookie },
      );
      assert.equal(download.status, 200);
      await download.arrayBuffer();
      const persisted = await readFile(
        join(data, "recovery-evidence.json"),
        "utf8",
      );
      for (const value of [
        passphrase,
        settings.client_secret,
        settings.s3_secret_key,
        data,
      ])
        assert.ok(!persisted.includes(value));
      const retry = await mounted();
      assert.equal(retry.warning, null);
      report = await get();
      assert.equal(report.evidence.outcomes.mounted.completed.name, retry.name);
      assert.equal(report.evidence.outcomes.mounted.warning, null);
      assert.equal(report.evidence.outcomes.mounted.completed.read_at, null);
      assert.deepEqual(report.snapshots, clusters);
    } finally {
      if (instance) await stop(instance.child);
      await rm(data, { recursive: true, force: true });
    }
  },
);

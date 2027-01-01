import { mkdir, readFile, copyFile, constants } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { validateJourney } from "./index.js";

export async function init(dir = "focusjourney") {
  try {
    await mkdir(dir);
  } catch (e) {
    if (e.code === "EEXIST")
      throw Error(
        "Starter directory already exists. Nothing overwritten. Use init with a new directory or run the existing journeys.json.",
      );
    throw e;
  }
  for (const name of [
    "schema.json",
    "journeys.json",
    "dialog.html",
    "menu.html",
    "form.html",
  ])
    await copyFile(
      new URL("./starter/" + name, import.meta.url),
      join(dir, name),
      constants.COPYFILE_EXCL,
    );
  console.log("Created", join(dir, "journeys.json"));
}

export const local = (u) =>
  (u.protocol === "file:" && !u.host && !u.pathname.startsWith("//")) ||
  (["http:", "https:"].includes(u.protocol) &&
    ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname));

export async function prepare(path, allowRemote = false) {
  let raw;
  try {
    raw = await readFile(path, "utf8");
  } catch (e) {
    if (e.code === "ENOENT")
      throw Error(
        "Config not found. Check the path or run focusjourney init to create focusjourney/journeys.json.",
      );
    throw e;
  }
  let config;
  try {
    config = JSON.parse(raw);
  } catch (e) {
    const location = e.message.match(
      /position \d+(?: \(line \d+ column \d+\))?/,
    );
    throw Error(
      "Invalid JSON " +
        (location?.[0] ?? "— check quotes, commas and brackets"),
    );
  }
  if (
    !config ||
    Object.keys(config).some((k) => !["$schema", "journeys"].includes(k)) ||
    (config.$schema !== undefined && config.$schema !== "./schema.json") ||
    !Array.isArray(config.journeys) ||
    !config.journeys.length ||
    config.journeys.length > 100
  )
    throw Error('Expected 1–100 journeys and optional $schema "./schema.json"');
  return config.journeys.map((j, i) => {
    try {
      validateJourney(j);
      if (Object.keys(j).some((k) => !["url", "steps", "name"].includes(k)))
        throw Error("Use only name, url and steps");
      if (
        typeof j.url !== "string" ||
        !j.url.trim() ||
        j.url.includes(String.fromCharCode(92)) ||
        /^file:\/{4}/i.test(j.url.trim())
      )
        throw Error("Each journey needs url with forward slashes.");
      const url = new URL(j.url, pathToFileURL(path));
      if (
        url.username ||
        url.password ||
        (url.protocol === "file:" && !local(url)) ||
        !["file:", "http:", "https:"].includes(url.protocol) ||
        (!allowRemote && !local(url))
      )
        throw Error(
          "Refusing URL. Use a local file or loopback. Credentials are forbidden.",
        );
      return { j, url };
    } catch (e) {
      throw Error("journeys[" + i + "]: " + e.message);
    }
  });
}

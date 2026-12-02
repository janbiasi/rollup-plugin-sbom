import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { rollup, type OutputAsset } from "rollup";
import { XMLParser } from "fast-xml-parser";
import type { Serialize } from "@cyclonedx/cyclonedx-library";

import pluginSbom from "../src/index";
import { PLUGIN_ID } from "../src/helpers";
import type { RollupPluginSbomOptions } from "../src/options";
import { createOutputTestHelpers } from "./test-helpers";

// only used for schema validation, the fixture itself is not read
const { isBomValidAccordingToSchema } = createOutputTestHelpers("resolution");

type NormalizedBom = Serialize.JSON.Types.Normalized.Bom;

// https://github.com/janbiasi/rollup-plugin-sbom/issues/372
describe("Root component options", () => {
    let projectDir: string;

    beforeEach(async () => {
        // outside of this repository, so only the project's own package.json and node_modules are used
        projectDir = await mkdtemp(join(tmpdir(), "rollup-plugin-sbom-372-"));
        await writeFile(
            join(projectDir, "package.json"),
            JSON.stringify({ name: "app-372", version: "1.0.0", dependencies: { dep: "1.0.0" } }),
        );
        await mkdir(join(projectDir, "node_modules", "dep"), { recursive: true });
        await writeFile(
            join(projectDir, "node_modules", "dep", "package.json"),
            JSON.stringify({ name: "dep", version: "1.0.0", main: "index.js" }),
        );
        await writeFile(join(projectDir, "node_modules", "dep", "index.js"), "export const dep = 1;\n");
        await writeFile(
            join(projectDir, "main.js"),
            "import { dep } from './node_modules/dep/index.js';\nconsole.log(dep);\n",
        );
        vi.spyOn(process, "cwd").mockReturnValue(projectDir);
    });

    afterEach(async () => {
        vi.restoreAllMocks();
        await rm(projectDir, { recursive: true, force: true });
    });

    async function build(options: RollupPluginSbomOptions) {
        const warnings: string[] = [];
        const bundle = await rollup({
            input: join(projectDir, "main.js"),
            plugins: [pluginSbom({ saveTimestamp: false, outFormats: ["json", "xml"], ...options })],
            onLog(level, log) {
                if (level === "warn" && log.plugin === PLUGIN_ID) {
                    warnings.push(log.message);
                }
            },
        });
        const { output } = await bundle.generate({ format: "es" });
        await bundle.close();

        const asset = (fileName: string) =>
            String((output.find((o) => o.fileName === fileName) as OutputAsset | undefined)?.source);
        return {
            warnings,
            rawJson: asset("cyclonedx/bom.json"),
            json: JSON.parse(asset("cyclonedx/bom.json")) as NormalizedBom,
            xml: new XMLParser({ ignoreAttributes: false }).parse(asset("cyclonedx/bom.xml")),
        };
    }

    test("it should write all options to metadata.component in JSON and XML", async () => {
        const { json, rawJson, xml, warnings } = await build({
            rootComponentExternalReferences: [{ url: "mailto:team@example.com", type: "support", comment: "Team" }],
            rootComponentVCS: "https://git.example.com/app",
            rootComponentBuildSystem: "https://ci.example.com/app",
            rootComponentProperties: [{ name: "owner", value: "team-a" }],
            rootComponentSupplier: { name: "Component Supplier", url: ["https://supplier.example.com"], contact: [] },
            rootComponentDescription: "configured description",
            rootComponentPublisher: "Acme Publishing",
            rootComponentCopyright: "(c) 2026 Acme",
            rootComponentCpe: "cpe:2.3:a:acme:app:1.0.0:*:*:*:*:*:*:*",
        });

        expect(warnings).toEqual([]);
        expect(isBomValidAccordingToSchema("v1.7", rawJson)).toBe(true);
        const component = json.metadata?.component;
        expect(component?.name).toEqual("app-372");
        expect(component?.description).toEqual("configured description");
        expect(component?.publisher).toEqual("Acme Publishing");
        expect(component?.copyright).toEqual("(c) 2026 Acme");
        expect(component?.cpe).toEqual("cpe:2.3:a:acme:app:1.0.0:*:*:*:*:*:*:*");
        expect(component?.supplier?.name).toEqual("Component Supplier");
        expect(component?.properties).toEqual([{ name: "owner", value: "team-a" }]);
        expect(component?.externalReferences?.map(({ type, url }) => `${type} ${url}`).sort()).toEqual([
            "build-system https://ci.example.com/app",
            "support mailto:team@example.com",
            "vcs https://git.example.com/app",
        ]);

        const xmlComponent = xml.bom.metadata.component;
        expect(xmlComponent.description).toEqual("configured description");
        expect(xmlComponent.externalReferences.reference).toHaveLength(3);
    });

    test("it should keep writing supplier and properties to the metadata", async () => {
        const { json, rawJson } = await build({
            supplier: { name: "BOM Supplier", url: ["https://bom.example.com"], contact: [{ name: "Jane" }] },
            properties: [
                { name: "duplicate", value: "1" },
                { name: "duplicate", value: "2" },
            ],
        });
        expect(json.metadata?.supplier).toEqual({
            name: "BOM Supplier",
            url: ["https://bom.example.com"],
            contact: [{ name: "Jane" }],
        });
        expect(json.metadata?.properties).toEqual([
            { name: "duplicate", value: "1" },
            { name: "duplicate", value: "2" },
        ]);
        expect(isBomValidAccordingToSchema("v1.7", rawJson)).toBe(true);
    });

    test("it should keep supplier and rootComponentSupplier in their own fields", async () => {
        const supplier = { name: "BOM Supplier", url: ["https://bom.example.com"], contact: [] };
        const onlySupplier = await build({ supplier });
        expect(onlySupplier.json.metadata?.supplier?.name).toEqual("BOM Supplier");
        expect(onlySupplier.json.metadata?.component?.supplier).toBeUndefined();

        const onlyRoot = await build({ rootComponentSupplier: supplier });
        expect(onlyRoot.json.metadata?.supplier).toBeUndefined();
        expect(onlyRoot.json.metadata?.component?.supplier?.name).toEqual("BOM Supplier");
    });

    test("it should build the root from name and version and keep the dependency edges", async () => {
        const { json, rawJson, warnings } = await build({
            autodetect: false,
            rootComponentName: "configured-app",
            rootComponentVersion: "2.0.0",
            rootComponentVCS: "https://git.example.com/app",
        });

        expect(warnings).toEqual([]);
        expect(isBomValidAccordingToSchema("v1.7", rawJson)).toBe(true);
        const component = json.metadata?.component;
        expect(component?.name).toEqual("configured-app");
        expect(component?.version).toEqual("2.0.0");
        expect(component?.purl).toBeUndefined();
        expect(component?.["bom-ref"]).toEqual("__root_component__");
        expect(component?.externalReferences?.map(({ type }) => type)).toEqual(["vcs"]);
        expect(json.dependencies?.find(({ ref }) => ref === "__root_component__")?.dependsOn).toEqual([
            "pkg:npm/dep@1.0.0",
        ]);
    });

    test("it should produce a valid SBOM for a configured root without a version", async () => {
        const { rawJson, json } = await build({ autodetect: false, rootComponentName: "configured-app" });
        expect(json.metadata?.component?.version).toBeUndefined();
        expect(isBomValidAccordingToSchema("v1.7", rawJson)).toBe(true);
    });

    test("it should treat empty lists as not set", async () => {
        const { warnings } = await build({
            autodetect: false,
            rootComponentExternalReferences: [],
            rootComponentProperties: [],
        });
        expect(warnings).toEqual([]);
    });

    test("it should warn when root component options are set without a root component", async () => {
        const { json, warnings } = await build({ autodetect: false, rootComponentDescription: "lost" });
        expect(json.metadata?.component).toBeUndefined();
        expect(warnings).toEqual([
            `[plugin ${PLUGIN_ID}] No root component available, ignoring "rootComponentDescription". Enable "autodetect" or set "rootComponentName".`,
        ]);
    });
});

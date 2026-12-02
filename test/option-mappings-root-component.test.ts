import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import * as CDX from "@cyclonedx/cyclonedx-library";
import spdxExpressionParse from "spdx-expression-parse";

import { applyOptionMappings, type MappingContext } from "../src/option-mappings";
import type { RollupPluginSbomOptions } from "../src/options";
import {
    FALLBACK_ROOT_COMPONENT_BOM_REF,
    resolveRootComponent,
    ROOT_COMPONENT_MAPPINGS,
} from "../src/option-mappings/root-component";

const builder = new CDX.Contrib.FromNodePackageJson.Builders.ComponentBuilder(
    new CDX.Contrib.FromNodePackageJson.Factories.ExternalReferenceFactory(),
    new CDX.Contrib.License.Factories.LicenseFactory(spdxExpressionParse),
);

function createContext(overrides: Partial<Pick<MappingContext, "spec" | "outFormats">> = {}) {
    const logs = { debug: [] as string[], info: [] as string[], warn: [] as string[] };
    const ctx: MappingContext = {
        spec: CDX.Spec.Spec1dot7,
        outFormats: ["json"],
        ...overrides,
        debug: (message) => logs.debug.push(message),
        info: (message) => logs.info.push(message),
        warn: (message) => logs.warn.push(message),
        error: (message) => {
            throw new Error(message);
        },
    };
    return { ctx, logs };
}

/** Applies the root component mappings the same way the plugin does */
function applyRootComponentOptions(
    component: CDX.Models.Component | undefined,
    options: RollupPluginSbomOptions,
    ctx: MappingContext,
) {
    applyOptionMappings(component, ROOT_COMPONENT_MAPPINGS, options, ctx, {
        targetName: "root component",
        missingTargetHint: `Enable "autodetect" or set "rootComponentName".`,
    });
}

function createComponent() {
    return new CDX.Models.Component(CDX.Enums.ComponentType.Application, "app", {
        description: "from package.json",
        externalReferences: new CDX.Models.ExternalReferenceRepository([
            new CDX.Models.ExternalReference("https://git.example.com/app", CDX.Enums.ExternalReferenceType.VCS),
        ]),
    });
}

function refsOf(component: CDX.Models.Component) {
    return Array.from(component.externalReferences, ({ url, type, comment }) => ({
        url: url.toString(),
        type,
        comment,
    }));
}

describe("ROOT_COMPONENT_MAPPINGS", () => {
    test("it should apply every option in a fixed order", () => {
        expect(Object.keys(ROOT_COMPONENT_MAPPINGS)).toEqual([
            "rootComponentExternalReferences",
            "rootComponentVCS",
            "rootComponentBuildSystem",
            "rootComponentProperties",
            "rootComponentSupplier",
            "rootComponentDescription",
            "rootComponentPublisher",
            "rootComponentCopyright",
            "rootComponentCpe",
        ]);
    });

    test("it should do nothing without configured options", () => {
        const { ctx, logs } = createContext();
        const component = createComponent();
        applyRootComponentOptions(component, {}, ctx);
        applyRootComponentOptions(undefined, { rootComponentVCS: "", rootComponentDescription: undefined }, ctx);
        expect(component.description).toEqual("from package.json");
        expect(refsOf(component)).toHaveLength(1);
        expect(logs.warn).toEqual([]);
    });

    test("it should warn once listing all ignored options when there is no root component", () => {
        const { ctx, logs } = createContext();
        applyRootComponentOptions(
            undefined,
            { rootComponentDescription: "desc", rootComponentVCS: "https://git.example.com" },
            ctx,
        );
        expect(logs.warn).toHaveLength(1);
        expect(logs.warn[0]).toContain('"rootComponentVCS", "rootComponentDescription"');
    });

    test("it should replace single values", () => {
        const { ctx } = createContext();
        const component = createComponent();
        applyRootComponentOptions(
            component,
            {
                rootComponentDescription: "configured",
                rootComponentPublisher: "Acme Publishing",
                rootComponentCopyright: "(c) 2026 Acme",
                rootComponentCpe: "cpe:2.3:a:acme:app:1.0.0:*:*:*:*:*:*:*",
                rootComponentSupplier: { name: "Acme", url: ["https://acme.example.com"], contact: [] },
            },
            ctx,
        );
        expect(component.description).toEqual("configured");
        expect(component.publisher).toEqual("Acme Publishing");
        expect(component.copyright?.toString()).toEqual("(c) 2026 Acme");
        expect(component.cpe).toEqual("cpe:2.3:a:acme:app:1.0.0:*:*:*:*:*:*:*");
        expect(component.supplier?.name).toEqual("Acme");
    });

    test("it should fail with a clear error for an invalid CPE", () => {
        const { ctx } = createContext();
        expect(() => applyRootComponentOptions(createComponent(), { rootComponentCpe: "not-a-cpe" }, ctx)).toThrow(
            '"rootComponentCpe" is not a valid CPE 2.2 or 2.3 string: not-a-cpe',
        );
    });

    test("it should append properties", () => {
        const { ctx } = createContext();
        const component = createComponent();
        component.properties.add(new CDX.Models.Property("existing", "1"));
        applyRootComponentOptions(component, { rootComponentProperties: [{ name: "owner", value: "team-a" }] }, ctx);
        expect(Array.from(component.properties, ({ name, value }) => `${name}=${value}`)).toEqual([
            "existing=1",
            "owner=team-a",
        ]);
    });

    describe("external references", () => {
        test("it should append references, keep the user comment and skip exact duplicates", () => {
            const { ctx } = createContext();
            const component = createComponent();
            applyRootComponentOptions(
                component,
                {
                    rootComponentExternalReferences: [
                        { url: "mailto:team@example.com", type: "support", comment: "Team A" },
                        { url: "mailto:team@example.com", type: "support" },
                        { url: "https://git.example.com/app", type: "vcs" },
                    ],
                },
                ctx,
            );
            expect(refsOf(component)).toEqual([
                { url: "https://git.example.com/app", type: "vcs", comment: undefined },
                { url: "mailto:team@example.com", type: "support", comment: "Team A" },
            ]);
        });

        test("it should only add VCS and build system references when none of that type exists", () => {
            const { ctx } = createContext();
            const component = createComponent();
            applyRootComponentOptions(
                component,
                {
                    rootComponentVCS: "https://other-git.example.com/app",
                    rootComponentBuildSystem: "https://ci.example.com/app",
                },
                ctx,
            );
            expect(refsOf(component)).toEqual([
                { url: "https://git.example.com/app", type: "vcs", comment: undefined },
                {
                    url: "https://ci.example.com/app",
                    type: "build-system",
                    comment: 'as declared via rollup-plugin-sbom config "rootComponentBuildSystem"',
                },
            ]);
        });

        test("it should treat explicit references as present before applying VCS and build system", () => {
            const { ctx } = createContext();
            const component = createComponent();
            applyRootComponentOptions(
                component,
                {
                    rootComponentBuildSystem: "https://ci-fallback.example.com",
                    rootComponentExternalReferences: [{ url: "https://ci.example.com", type: "build-system" }],
                },
                ctx,
            );
            expect(refsOf(component).filter(({ type }) => type === "build-system")).toEqual([
                { url: "https://ci.example.com", type: "build-system", comment: undefined },
            ]);
        });

        test("it should skip unknown types with a dedicated warning", () => {
            const { ctx, logs } = createContext();
            const component = createComponent();
            applyRootComponentOptions(
                component,
                // @ts-expect-error -- simulate a JS config with a typo
                { rootComponentExternalReferences: [{ url: "https://example.com", type: "websiet" }] },
                ctx,
            );
            expect(refsOf(component)).toHaveLength(1);
            expect(logs.warn).toEqual([
                'Skipped external reference https://example.com from "rootComponentExternalReferences": unknown type "websiet"',
            ]);
        });

        test("it should skip types which the spec version does not support", () => {
            const { ctx, logs } = createContext({ spec: CDX.Spec.Spec1dot4 });
            const component = createComponent();
            applyRootComponentOptions(
                component,
                { rootComponentExternalReferences: [{ url: "https://example.com/sc", type: "source-distribution" }] },
                ctx,
            );
            expect(refsOf(component)).toHaveLength(1);
            expect(logs.warn).toEqual([
                'Skipped external reference https://example.com/sc from "rootComponentExternalReferences": type "source-distribution" is not supported by CycloneDX 1.4',
            ]);
        });

        test("it should warn about URIs which are dropped in XML output", () => {
            const reference = { url: "a#b#c", type: "website" } as const;
            const xml = createContext({ outFormats: ["json", "xml"] });
            applyRootComponentOptions(createComponent(), { rootComponentExternalReferences: [reference] }, xml.ctx);
            expect(xml.logs.warn).toEqual([
                'External reference a#b#c from "rootComponentExternalReferences" is not a valid URI and will be omitted in XML output',
            ]);

            const json = createContext({ outFormats: ["json"] });
            applyRootComponentOptions(createComponent(), { rootComponentExternalReferences: [reference] }, json.ctx);
            expect(json.logs.warn).toEqual([]);
        });
    });
});

describe("resolveRootComponent", () => {
    let projectDir: string;

    beforeEach(async () => {
        projectDir = await mkdtemp(join(tmpdir(), "rollup-plugin-sbom-root-"));
    });

    afterEach(async () => {
        await rm(projectDir, { recursive: true, force: true });
    });

    async function writePackageJson() {
        await writeFile(
            join(projectDir, "package.json"),
            JSON.stringify({ name: "@acme/app", version: "1.2.3", dependencies: { react: "^19.0.0" } }),
        );
    }

    test("it should autodetect the root component from the package.json", async () => {
        await writePackageJson();
        const { ctx } = createContext();
        const { component, packageJson } = await resolveRootComponent(
            ctx,
            { autodetect: true, rootComponentType: "application" },
            builder,
            projectDir,
        );
        expect(component?.name).toEqual("app");
        expect(component?.group).toEqual("@acme");
        expect(component?.purl).toEqual("pkg:npm/%40acme/app@1.2.3");
        expect(component?.bomRef.value).toEqual("pkg:npm/%40acme/app@1.2.3");
        expect(packageJson?.name).toEqual("@acme/app");
    });

    test("it should fail when autodetection cannot read a package.json", async () => {
        const { ctx } = createContext();
        await expect(
            resolveRootComponent(ctx, { autodetect: true, rootComponentType: "application" }, builder, projectDir),
        ).rejects.toThrow(/^autodetection failed: /);
    });

    test("it should warn when name and version are configured while autodetection is enabled", async () => {
        await writePackageJson();
        const { ctx, logs } = createContext();
        const { component } = await resolveRootComponent(
            ctx,
            { autodetect: true, rootComponentType: "application", rootComponentName: "ignored" },
            builder,
            projectDir,
        );
        expect(component?.name).toEqual("app");
        expect(logs.warn).toHaveLength(1);
        expect(logs.warn[0]).toContain('"rootComponentName" and "rootComponentVersion" are ignored');
    });

    test("it should not create a root component when autodetection is disabled without a name", async () => {
        await writePackageJson();
        const { ctx, logs } = createContext();
        const result = await resolveRootComponent(
            ctx,
            { autodetect: false, rootComponentType: "application" },
            builder,
            projectDir,
        );
        expect(result).toEqual({ component: undefined, packageJson: undefined });
        expect(logs.warn).toEqual([]);
    });

    test("it should create the root component from name and version without a purl", async () => {
        const { ctx } = createContext();
        const { component, packageJson } = await resolveRootComponent(
            ctx,
            {
                autodetect: false,
                rootComponentType: "library",
                rootComponentName: "my-app",
                rootComponentVersion: "2.0.0",
            },
            builder,
            projectDir,
        );
        expect(component?.type).toEqual("library");
        expect(component?.name).toEqual("my-app");
        expect(component?.version).toEqual("2.0.0");
        expect(component?.purl).toBeUndefined();
        expect(component?.bomRef.value).toEqual(FALLBACK_ROOT_COMPONENT_BOM_REF);
        expect(packageJson).toBeUndefined();
    });

    test("it should still read an existing package.json to link the direct dependencies", async () => {
        await writePackageJson();
        const { ctx } = createContext();
        const { component, packageJson } = await resolveRootComponent(
            ctx,
            { autodetect: false, rootComponentType: "application", rootComponentName: "my-app" },
            builder,
            projectDir,
        );
        expect(component?.name).toEqual("my-app");
        expect(packageJson?.dependencies).toEqual({ react: "^19.0.0" });
    });
});

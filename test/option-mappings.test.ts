import { describe, expect, test } from "vitest";
import * as CDX from "@cyclonedx/cyclonedx-library";

import { METADATA_MAPPINGS } from "../src/option-mappings/metadata";
import {
    appendProperties,
    applyOptionMappings,
    isSet,
    type MappingContext,
    type OptionMappings,
} from "../src/option-mappings";

function createContext() {
    const logs = { debug: [] as string[], warn: [] as string[] };
    const ctx: MappingContext = {
        spec: CDX.Spec.Spec1dot7,
        outFormats: ["json"],
        debug: (message) => logs.debug.push(message),
        info: () => {},
        warn: (message) => logs.warn.push(message),
        error: (message) => {
            throw new Error(message);
        },
    };
    return { ctx, logs };
}

describe("isSet", () => {
    test("it should treat undefined, null, empty strings and empty lists as not set", () => {
        expect([undefined, null, "", []].map(isSet)).toEqual([false, false, false, false]);
        expect(["a", 0, false, [1], {}].map(isSet)).toEqual([true, true, true, true, true]);
    });
});

describe("applyOptionMappings", () => {
    test("it should apply configured options in table order and skip unset ones", () => {
        const { ctx } = createContext();
        const calls: string[] = [];
        const mappings = {
            outDir: (target: string[], value: string) => target.push(`outDir=${value}`),
            outFilename: (target: string[], value: string) => target.push(`outFilename=${value}`),
            supplier: (target: string[]) => target.push("supplier"),
        } satisfies OptionMappings<string[]>;

        applyOptionMappings(calls, mappings, { outFilename: "b", outDir: "a", supplier: undefined }, ctx, {
            targetName: "target",
        });
        expect(calls).toEqual(["outDir=a", "outFilename=b"]);
    });

    test("it should warn once with the hint when the target is missing", () => {
        const { ctx, logs } = createContext();
        const missingMetadata = (): CDX.Models.Metadata | undefined => undefined;
        applyOptionMappings(missingMetadata(), METADATA_MAPPINGS, { properties: [{ name: "k", value: "v" }] }, ctx, {
            targetName: "metadata",
            missingTargetHint: "Some hint.",
        });
        expect(logs.warn).toEqual(['No metadata available, ignoring "properties". Some hint.']);
    });
});

describe("METADATA_MAPPINGS", () => {
    test("it should write supplier and properties to the metadata in a fixed order", () => {
        expect(Object.keys(METADATA_MAPPINGS)).toEqual(["supplier", "properties"]);

        const { ctx } = createContext();
        const metadata = new CDX.Models.Metadata();
        applyOptionMappings(
            metadata,
            METADATA_MAPPINGS,
            {
                supplier: { name: "Acme", url: ["https://acme.example.com"], contact: [{ name: "Jane" }] },
                properties: [
                    { name: "duplicate", value: "1" },
                    { name: "duplicate", value: "2" },
                ],
            },
            ctx,
            { targetName: "metadata" },
        );
        expect(metadata.supplier?.name).toEqual("Acme");
        expect(Array.from(metadata.supplier?.contact ?? [], ({ name }) => name)).toEqual(["Jane"]);
        expect(Array.from(metadata.properties, ({ name, value }) => `${name}=${value}`)).toEqual([
            "duplicate=1",
            "duplicate=2",
        ]);
    });
});

describe("type safety", () => {
    // These checks run in `tsc --noEmit` (`pnpm lint:ts`): an unused @ts-expect-error fails type checking
    test("mapping tables reject unknown options and mismatched value types", () => {
        const writeNumber = (_: CDX.Models.Component, value: number) => value;
        const tables = [
            // @ts-expect-error -- unknown option key
            { rootComponentFoo: () => {} } satisfies OptionMappings<CDX.Models.Component>,
            // @ts-expect-error -- "rootComponentDescription" is a string, not a number
            { rootComponentDescription: writeNumber } satisfies OptionMappings<CDX.Models.Component>,
            // @ts-expect-error -- a string option cannot be appended as properties
            { rootComponentDescription: appendProperties } satisfies OptionMappings<CDX.Models.Component>,
            // valid counterpart
            { properties: appendProperties } satisfies OptionMappings<CDX.Models.Metadata>,
        ];
        expect(tables).toHaveLength(4);
    });
});

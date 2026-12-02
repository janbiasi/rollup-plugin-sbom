import * as CDX from "@cyclonedx/cyclonedx-library";

import type { RollupPluginSbomOptions } from "../options";

/**
 * Any key of the plugin options
 */
export type OptionKey = keyof RollupPluginSbomOptions;

/**
 * The value of a configured option, `undefined` and `null` excluded
 */
export type OptionValue<TKey extends OptionKey> = NonNullable<RollupPluginSbomOptions[TKey]>;

/**
 * Minimal context needed by option mappings.
 * Deliberately decoupled from rollup's `PluginContext` to keep it easily testable.
 */
export interface MappingContext {
    spec: NonNullable<(typeof CDX.Spec.SpecVersionDict)[CDX.Spec.Version]>;
    outFormats: readonly string[];
    debug(message: string): void;
    info(message: string): void;
    warn(message: string): void;
    /** Fails the build, `cause` is attached as `meta.error` */
    error(message: string, cause?: unknown): never;
}

/**
 * Writes the value of option `TKey` to a target model, e.g. the BOM metadata or the root component
 */
export type OptionMapping<TTarget, TKey extends OptionKey> = (
    target: TTarget,
    value: OptionValue<TKey>,
    ctx: MappingContext,
) => void;

/**
 * A table of option mappings for one target. Check a table with `satisfies OptionMappings<TTarget>`:
 * unknown option keys are rejected and every entry receives the value type of its own option.
 * Entries are applied in the order they are listed.
 */
export type OptionMappings<TTarget> = { [TKey in OptionKey]?: OptionMapping<TTarget, TKey> };

/**
 * Options that are covered by a mapping table, derived from the table itself
 */
export type MappedOption<TTable> = keyof TTable & OptionKey;

/**
 * Empty strings and empty lists count as not set
 */
export function isSet<TValue>(value: TValue): value is NonNullable<TValue> {
    return value !== undefined && value !== null && value !== "" && !(Array.isArray(value) && value.length === 0);
}

/**
 * Prepare one option of a table, keeping the option key, its value and its mapping correlated
 */
function prepareOption<TTarget, TMappings extends OptionMappings<TTarget>, TKey extends MappedOption<TMappings>>(
    mappings: TMappings,
    key: TKey,
    options: RollupPluginSbomOptions,
    ctx: MappingContext,
) {
    // widening to the table type (no cast) lets TypeScript correlate the key with its mapping
    const table: OptionMappings<TTarget> = mappings;
    const mapping: OptionMapping<TTarget, TKey> | undefined = table[key];
    const value = options[key];
    return mapping && isSet(value) ? [{ key, apply: (target: TTarget) => mapping(target, value, ctx) }] : [];
}

/**
 * Apply all configured options of a mapping table to its target, in table order.
 * The table is checked against the type of `target`.
 * Without a target, a single warning lists the ignored options, followed by the optional `missingTargetHint`.
 */
export function applyOptionMappings<TTarget, TMappings extends OptionMappings<TTarget>>(
    target: TTarget | undefined,
    mappings: TMappings,
    options: RollupPluginSbomOptions,
    ctx: MappingContext,
    { targetName, missingTargetHint }: { targetName: string; missingTargetHint?: string },
): void {
    // Object.keys is typed as string[], the keys of a mapping table are its options by construction
    const keys = Object.keys(mappings) as MappedOption<TMappings>[];
    const configured = keys.flatMap((key) =>
        prepareOption<TTarget, TMappings, typeof key>(mappings, key, options, ctx),
    );
    if (configured.length === 0) {
        return;
    }

    if (target === undefined) {
        ctx.warn(
            `No ${targetName} available, ignoring ${configured.map(({ key }) => `"${key}"`).join(", ")}.` +
                (missingTargetHint ? ` ${missingTargetHint}` : ""),
        );
        return;
    }

    for (const { key, apply } of configured) {
        apply(target);
        ctx.debug(`Applied "${key}" to the ${targetName}`);
    }
}

/**
 * Mapping which appends name-value properties to the target
 */
export function appendProperties(
    target: { properties: CDX.Models.PropertyRepository },
    properties: { name: string; value: string }[],
): void {
    for (const { name, value } of properties) {
        target.properties.add(new CDX.Models.Property(name, value));
    }
}

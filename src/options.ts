import { Enums, Spec, Models } from "@cyclonedx/cyclonedx-library";
import type { OrganizationalEntityOption } from "./types/organizational-entity-option";

/**
 * A method which can transform a BOM model.
 * Changes are applied directly to the BOM.
 */
type BomTransformHookFn = (bom: Models.Bom) => void;

/**
 * SBOM plugin configuration options
 * @see https://github.com/janbiasi/rollup-plugin-sbom?tab=readme-ov-file#configuration-options
 */
export interface RollupPluginSbomOptions {
    /**
     * Specification version to use, defaults to {@link Spec.Spec1dot7}
     * @since 1.0.0
     */
    specVersion?: `${Spec.Version}`;
    /**
     * Defaults to Application
     * @since 1.0.0
     */
    rootComponentType?: `${Enums.ComponentType}`;
    /**
     * Name of the root component, used only when `autodetect` is disabled.
     * Without it, no root component is created when autodetection is disabled.
     * @since 5.1.0
     */
    rootComponentName?: string | undefined;
    /**
     * Version of the root component, used only when `autodetect` is disabled.
     * @since 5.1.0
     */
    rootComponentVersion?: string | undefined;
    /**
     * Additional external references of the root component (`metadata.component.externalReferences`).
     * They are added alongside the references detected from the `package.json`, exact duplicates are skipped.
     * Types which are not supported by the configured `specVersion` are skipped with a warning.
     * @since 5.1.0
     * @see https://cyclonedx.org/docs/1.7/json/#metadata_component_externalReferences
     */
    rootComponentExternalReferences?:
        { url: string; type: `${Enums.ExternalReferenceType}`; comment?: string }[] | undefined;
    /**
     * URL of the version control system, added as external reference of type `vcs`
     * unless the root component already has one (e.g. from the `repository` field of the `package.json`).
     * @since 5.1.0
     */
    rootComponentVCS?: string | undefined;
    /**
     * URL of the build system, added as external reference of type `build-system`
     * unless the root component already has one.
     * @since 5.1.0
     */
    rootComponentBuildSystem?: string | undefined;
    /**
     * Additional properties of the root component (`metadata.component.properties`).
     * Not to be confused with {@link properties}, which are written to `metadata.properties`.
     * @since 5.1.0
     */
    rootComponentProperties?: { name: string; value: string }[] | undefined;
    /**
     * The organization that supplied the root component (`metadata.component.supplier`).
     * Not to be confused with {@link supplier}, which is written to `metadata.supplier`.
     * @since 5.1.0
     */
    rootComponentSupplier?: OrganizationalEntityOption | undefined;
    /**
     * Description of the root component, replaces the description from the `package.json`
     * @since 5.1.0
     */
    rootComponentDescription?: string | undefined;
    /**
     * The person(s) or organization(s) that published the root component
     * @since 5.1.0
     */
    rootComponentPublisher?: string | undefined;
    /**
     * Copyright notice of the root component
     * @since 5.1.0
     */
    rootComponentCopyright?: string | undefined;
    /**
     * CPE of the root component (CPE 2.2 or 2.3 format). Invalid values fail the build.
     * @since 5.1.0
     * @example
     * "cpe:2.3:a:acme:my-app:1.0.0:*:*:*:*:*:*:*"
     */
    rootComponentCpe?: string | undefined;
    /**
     * Output directory to use, defaults to `"cyclonedx"`.
     * Note: you don't need to prefix the build output path as the plugin
     * uses the internal file emitter to write files.
     * @since 1.0.0
     */
    outDir?: string;
    /**
     * The base filename for the SBOM files, defaults to 'bom'
     * @since 1.0.0
     */
    outFilename?: string;
    /**
     * The formats to output, defaults to ['json', 'xml']
     * @since 1.0.0
     */
    outFormats?: ("json" | "xml")[];
    /**
     * If you want to save the timestamp of the generation, defaults to `true`
     * @since 1.0.0
     */
    saveTimestamp?: boolean;
    /**
     * If you want to get the root package registered automatically, defaults to `true`.
     * You may set this to `false` if your project does not have a `package.json`
     * @since 1.0.0
     */
    autodetect?: boolean;
    /**
     * Whether to generate a serial number for the BOM. Defaults to `false`.
     * @since 1.0.0
     */
    generateSerial?: boolean;
    /**
     * Whether to sort lists (components, tools, dependencies, licenses, …) in the serialized SBOM
     * to get deterministic output across builds. Defaults to `true`.
     * @since 5.0.0
     */
    sortLists?: boolean;
    /**
     * Whether to generate a SBOM in the `.well-known` directory. Defaults to `true`.
     * @since 1.0.0
     */
    includeWellKnown?: boolean;
    /**
     * The organization that supplied the component that the BOM describes, written to `metadata.supplier`.
     * The supplier may often be the manufacturer, but may also be a distributor or repackager.
     * Use {@link rootComponentSupplier} to set `metadata.component.supplier` instead.
     * @since 1.1.0
     */
    supplier?: OrganizationalEntityOption | undefined;
    /**
     * Provides the ability to document properties in a name-value store.
     * This provides flexibility to include data not officially supported in the standard without
     * having to use additional namespaces or create extensions. Unlike key-value stores, properties
     * support duplicate names, each potentially having different values.
     *
     * Property names of interest to the general public are encouraged to be registered in the
     * CycloneDX Property Taxonomy. Formal registration is OPTIONAL.
     *
     * @since 1.1.0
     * @see https://github.com/CycloneDX/cyclonedx-property-taxonomy
     */
    properties?: { name: string; value: string }[] | undefined;
    /**
     * Whether to collect license evidence and attach them to the resulting SBOM.
     *
     * @default false
     * @since 3.0.0
     * @see https://cyclonedx.org/use-cases/open-source-licensing/
     */
    collectLicenseEvidence?: boolean;
    /**
     * Optional method to enable setting additional properties in the BOM before collecting it.
     * This can be useful if you need to add information which the plugin doesn't support at the time being.
     *
     * @since 2.1.0
     * @param {Models.Bom} bom The initial SBOM for the project
     * @returns The modified SBOM
     */
    beforeCollect?: BomTransformHookFn | undefined;
    /**
     * Optional method to enable modifying the BOM after collecting it.
     * This can be useful if there's a temporary issue in generation.
     * If you need to add additional properties it is recommended to use {@link beforeCollect}.
     *
     * @since 2.1.0
     * @param {Models.Bom} bom The generated SBOM for the project
     * @returns The modified SBOM
     */
    afterCollect?: BomTransformHookFn | undefined;
}

export const DEFAULT_OPTIONS = {
    specVersion: Spec.Version.v1dot7,
    rootComponentType: Enums.ComponentType.Application,
    outDir: "cyclonedx",
    outFilename: "bom",
    outFormats: ["json"],
    saveTimestamp: true,
    autodetect: true,
    generateSerial: false,
    sortLists: true,
    includeWellKnown: true,
    supplier: undefined,
    properties: undefined,
    collectLicenseEvidence: false,
    beforeCollect: undefined,
    afterCollect: undefined,
    rootComponentName: undefined,
    rootComponentVersion: undefined,
    rootComponentExternalReferences: undefined,
    rootComponentVCS: undefined,
    rootComponentBuildSystem: undefined,
    rootComponentProperties: undefined,
    rootComponentSupplier: undefined,
    rootComponentDescription: undefined,
    rootComponentPublisher: undefined,
    rootComponentCopyright: undefined,
    rootComponentCpe: undefined,
} satisfies RollupPluginSbomOptions;

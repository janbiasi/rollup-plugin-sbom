import * as CDX from "@cyclonedx/cyclonedx-library";

import { readPackage, type NormalizedPackageJson } from "../package-reader";
import { composePackageUrlFromPackageJson } from "../purl";
import type { ComponentType } from "@cyclonedx/cyclonedx-library/Enums";

import { convertOrganizationalEntityOptionToModel } from "../helpers";
import { appendProperties, isSet, type MappingContext, type OptionMappings, type OptionValue } from "./index";
import type { RollupPluginSbomOptions } from "../options";

/**
 * The bom-ref of a root component which was not autodetected
 */
export const FALLBACK_ROOT_COMPONENT_BOM_REF = "__root_component__";

/**
 * Resolve the root component of the SBOM.
 *
 * - With `autodetect` enabled, the root component is built from the `package.json` in `cwd`.
 * - With `autodetect` disabled and a `rootComponentName`, the root component is built from name and version.
 *   An existing `package.json` is only read to link the direct dependencies.
 * - Otherwise there is no root component.
 *
 * @since 5.1.0
 */
export async function resolveRootComponent(
    ctx: MappingContext,
    options: Pick<RollupPluginSbomOptions, "rootComponentName" | "rootComponentVersion"> &
        Required<Pick<RollupPluginSbomOptions, "autodetect" | "rootComponentType">>,
    builder: CDX.Contrib.FromNodePackageJson.Builders.ComponentBuilder,
    cwd: string = process.cwd(),
): Promise<{ component: CDX.Models.Component | undefined; packageJson: NormalizedPackageJson | undefined }> {
    // passed through unchanged like before, the option type only allows known component types
    const type = options.rootComponentType as ComponentType;

    if (options.autodetect) {
        if (isSet(options.rootComponentName) || isSet(options.rootComponentVersion)) {
            ctx.warn(
                `"rootComponentName" and "rootComponentVersion" are ignored because "autodetect" is enabled, the root component is detected from the package.json`,
            );
        }

        // kept in a single try block, so every failure surfaces as "autodetection failed"
        try {
            ctx.debug(`Autodetection enabled, trying to resolve root component`);
            const rootPkg = await readPackage(cwd);
            ctx.info(`Detected root ${rootPkg.name} v${rootPkg.version}`);

            const component = builder.makeComponent(rootPkg, type);
            if (!component) {
                return ctx.error(`could not construct root component`);
            }

            component.version = rootPkg.version;
            const rootComponentPurl = composePackageUrlFromPackageJson(rootPkg);
            if (rootComponentPurl) {
                component.purl = rootComponentPurl.toString();
                component.bomRef.value = rootComponentPurl.toString();
            } else {
                ctx.warn(`Failed to compose package URL for ${rootPkg.name}@${rootPkg.version}`);
            }

            return { component, packageJson: rootPkg };
        } catch (err) {
            return ctx.error(`autodetection failed: ${err instanceof Error ? err.message : err}`, err);
        }
    }

    if (!isSet(options.rootComponentName)) {
        if (isSet(options.rootComponentVersion)) {
            ctx.warn(`"rootComponentVersion" is ignored because "rootComponentName" is not set`);
        }
        return { component: undefined, packageJson: undefined };
    }

    // no purl on purpose: without a package.json we cannot claim this is an npm package
    const component = builder.makeComponent(
        { name: options.rootComponentName, version: options.rootComponentVersion },
        type,
    );
    if (!component) {
        return ctx.error(`could not construct root component from "rootComponentName"`);
    }
    component.bomRef.value = FALLBACK_ROOT_COMPONENT_BOM_REF;
    ctx.info(`Using configured root ${component.name}${component.version ? ` v${component.version}` : ""}`);

    let packageJson: NormalizedPackageJson | undefined;
    try {
        packageJson = await readPackage(cwd);
        ctx.debug(`Using package.json to link the direct dependencies of the root component`);
    } catch {
        ctx.debug(`No readable package.json found, the root component will not have dependencies`);
    }

    return { component, packageJson };
}

/**
 * Options written to the root component (`metadata.component`), applied in this order:
 * explicit references come first, so a configured `vcs` or `build-system` reference counts as already present.
 * @since 5.1.0
 */
export const ROOT_COMPONENT_MAPPINGS = {
    rootComponentExternalReferences: (component, references, ctx) => {
        for (const reference of references) {
            addExternalReference(component, reference, ctx, { source: "rootComponentExternalReferences" });
        }
    },
    rootComponentVCS: (component, url, ctx) => {
        addExternalReference(component, { url, type: "vcs" }, ctx, {
            source: "rootComponentVCS",
            comment: `as declared via rollup-plugin-sbom config "rootComponentVCS"`,
            onlyIfMissing: true,
        });
    },
    rootComponentBuildSystem: (component, url, ctx) => {
        addExternalReference(component, { url, type: "build-system" }, ctx, {
            source: "rootComponentBuildSystem",
            comment: `as declared via rollup-plugin-sbom config "rootComponentBuildSystem"`,
            onlyIfMissing: true,
        });
    },
    rootComponentProperties: appendProperties,
    rootComponentSupplier: (component, supplier) => {
        component.supplier = convertOrganizationalEntityOptionToModel(supplier);
    },
    rootComponentDescription: (component, description) => {
        component.description = description;
    },
    rootComponentPublisher: (component, publisher) => {
        component.publisher = publisher;
    },
    rootComponentCopyright: (component, copyright) => {
        component.copyright = copyright;
    },
    rootComponentCpe: (component, cpe, ctx) => {
        // the CPE setter validates and throws a TypeError for invalid values
        try {
            component.cpe = cpe;
        } catch {
            ctx.error(`"rootComponentCpe" is not a valid CPE 2.2 or 2.3 string: ${cpe}`);
        }
    },
} satisfies OptionMappings<CDX.Models.Component>;

/**
 * Adds an external reference to a component after validating it. Exact duplicates are skipped.
 * The `comment` overrides the comment of the reference, `source` names the option in log messages.
 */
function addExternalReference(
    component: CDX.Models.Component,
    reference: OptionValue<"rootComponentExternalReferences">[number],
    ctx: MappingContext,
    {
        source,
        comment = reference.comment,
        onlyIfMissing = false,
    }: {
        source: string;
        comment?: string;
        onlyIfMissing?: boolean;
    },
): void {
    const { url } = reference;
    const type = Object.values(CDX.Enums.ExternalReferenceType).find((known) => known === reference.type);

    if (type === undefined) {
        ctx.warn(`Skipped external reference ${url} from "${source}": unknown type "${reference.type}"`);
        return;
    }

    if (!ctx.spec.supportsExternalReferenceType(type)) {
        ctx.warn(
            `Skipped external reference ${url} from "${source}": type "${type}" is not supported by CycloneDX ${ctx.spec.version}`,
        );
        return;
    }

    const existing = Array.from(component.externalReferences);
    if (onlyIfMissing && existing.some((ref) => ref.type === type)) {
        ctx.debug(`Skipped external reference ${url} from "${source}": the component already has a "${type}"`);
        return;
    }
    if (existing.some((ref) => ref.type === type && ref.url.toString() === url)) {
        ctx.debug(`Skipped external reference ${url} from "${source}": duplicate`);
        return;
    }

    if (ctx.outFormats.includes("xml") && !CDX.Serialize.XML.Types.XmlSchema.isAnyURI(url)) {
        ctx.warn(`External reference ${url} from "${source}" is not a valid URI and will be omitted in XML output`);
    }

    component.externalReferences.add(new CDX.Models.ExternalReference(url, type, { comment }));
    ctx.debug(`Added external reference ${url} (${type}) from "${source}"`);
}

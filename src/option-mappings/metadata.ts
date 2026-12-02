import type * as CDX from "@cyclonedx/cyclonedx-library";

import { convertOrganizationalEntityOptionToModel } from "../helpers";
import { appendProperties, type OptionMappings } from "./index";

/**
 * Options written to the BOM metadata (`metadata`), applied in this order
 * @since 5.1.0
 */
export const METADATA_MAPPINGS = {
    supplier: (metadata, supplier) => {
        metadata.supplier = convertOrganizationalEntityOptionToModel(supplier);
    },
    properties: appendProperties,
} satisfies OptionMappings<CDX.Models.Metadata>;

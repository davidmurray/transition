/*
 * Copyright 2026, Polytechnique Montreal and contributors
 *
 * This file is licensed under the MIT License.
 * License text available at https://opensource.org/licenses/MIT
 */
import { ObjectWithHistory } from 'chaire-lib-common/lib/utils/objects/ObjectWithHistory';
import type { GenericAttributes } from 'chaire-lib-common/lib/utils/objects/GenericObject';
import {
    isAccessibilityPolygonCalculationMethod,
    type AccessibilityPolygonCalculationMethod
} from '../accessibilityMap/TransitAccessibilityMapRouting';

export const MAX_DISTANCE_FROM_NODES_METERS = 20000;
export const DEFAULT_DISTANCE_FROM_NODES_METERS = 500;

export interface TransitServiceCoverageCalculationOptions {
    isCancelled?: (() => boolean) | false;
    port?: number;
    /**
     * Additional properties to add to each accessibility polygon calculated
     *
     * @type {{ [key: string]: any }}
     * @memberof TransitServiceCoverageCalculationOptions
     */
    additionalProperties?: { [key: string]: any };
    [key: string]: any;
}


export interface TransitServiceCoverageCalculationAttributes extends GenericAttributes {
    scenarioId?: string;
    distanceFromNodesMeters?: number | null;
    polygonCalculationMethod?: AccessibilityPolygonCalculationMethod;
    calculatePopulation?: boolean;
    populationDataSourceName?: string;
    only_agencies?: string[];
    except_agencies?: string[];
    only_lines?: string[];
    except_lines?: string[];
    only_modes?: string[];
    except_modes?: string[];
}


export interface TransitServiceCoverageResult {
    polygons: GeoJSON.FeatureCollection<GeoJSON.MultiPolygon>;
}


class TransitServiceCoverage extends ObjectWithHistory<TransitServiceCoverageCalculationAttributes> {
    constructor(attributes: Partial<TransitServiceCoverageCalculationAttributes> = {}, isNew = false) {
        super(
            {
                ...attributes,
                distanceFromNodesMeters: attributes.distanceFromNodesMeters ?? DEFAULT_DISTANCE_FROM_NODES_METERS,
                polygonCalculationMethod: attributes.polygonCalculationMethod ?? 'buffer'
            },
            isNew
        );
    }

    validate(): boolean {
        this._isValid = true;
        this.errors = [];

        if (!this.attributes.scenarioId) {
            this._isValid = false;
            this.errors.push('transit:transitRouting:errors:ScenarioIsMissing');
        }

        const distanceFromNodesMeters = this.attributes.distanceFromNodesMeters;
        if (distanceFromNodesMeters === undefined || distanceFromNodesMeters === null) {
            this._isValid = false;
            this.errors.push('transit:serviceCoverage:errors:DistanceFromNodesIsRequired');
        } else if (
            !Number.isFinite(distanceFromNodesMeters) ||
            distanceFromNodesMeters <= 0 ||
            distanceFromNodesMeters > MAX_DISTANCE_FROM_NODES_METERS
        ) {
            this._isValid = false;
            this.errors.push('transit:serviceCoverage:errors:DistanceFromNodesIsInvalid');
        }

        if (!isAccessibilityPolygonCalculationMethod(this.attributes.polygonCalculationMethod)) {
            this._isValid = false;
            this.errors.push('transit:transitRouting:errors:PolygonCalculationMethodIsInvalid');
        }

        return this._isValid;
    }
}

export default TransitServiceCoverage;

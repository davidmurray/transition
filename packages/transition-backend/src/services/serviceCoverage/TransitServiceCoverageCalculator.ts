/*
 * Copyright 2026, Polytechnique Montreal and contributors
 *
 * This file is licensed under the MIT License.
 * License text available at https://opensource.org/licenses/MIT
 */

import knex from 'chaire-lib-backend/lib/config/shared/db.config';
import TransitServiceCoverage, {
    type TransitServiceCoverageCalculationAttributes,
    type TransitServiceCoverageResult
} from 'transition-common/lib/services/serviceCoverage/TransitServiceCoverage';
import nodeDbQueries from '../../models/db/transitNodes.db.queries';
import { unionCircles } from '../../models/db/geometryUtils.db.queries';
import censusDbQueries from '../../models/db/census.db.queries';
import { generateIsochronePolygonsWithPostGIS } from '../isochrones/IsochronePolygonGenerator';

interface ServedNodeQueryResult {
    rows: Array<{ node_id: string }>;
}

export class TransitServiceCoverageCalculator {
    static async calculateWithPolygons(
        attributes: TransitServiceCoverageCalculationAttributes
    ): Promise<TransitServiceCoverageResult> {
        const coverage = new TransitServiceCoverage(attributes);
        if (!coverage.validate()) {
            throw new Error(`Invalid service coverage attributes: ${coverage.errors.join(', ')}`);
        }
        const { scenarioId, distanceFromNodesMeters } = coverage.attributes;

        if (
            scenarioId === undefined ||
            scenarioId === null ||
            distanceFromNodesMeters === undefined ||
            distanceFromNodesMeters === null
        ) {
            throw new Error('Missing required service coverage attributes');
        }

        const filterConditions: string[] = [];
        const filterBindings: string[][] = [];
        const addArrayFilter = (
            column: string,
            values: string[] | undefined,
            operator: '= ANY' | '<> ALL',
            postgresType: 'uuid' | 'varchar' = 'uuid'
        ) => {
            if (values && values.length > 0) {
                filterConditions.push(`${column} ${operator} (?::${postgresType}[])`);
                filterBindings.push(values);
            }
        };
        addArrayFilter('line.agency_id', attributes.only_agencies, '= ANY');
        addArrayFilter('line.agency_id', attributes.except_agencies, '<> ALL');
        addArrayFilter('line.id', attributes.only_lines, '= ANY');
        addArrayFilter('line.id', attributes.except_lines, '<> ALL');
        addArrayFilter('line.mode', attributes.only_modes, '= ANY', 'varchar');
        addArrayFilter('line.mode', attributes.except_modes, '<> ALL', 'varchar');

        const { rows } = await knex.raw<ServedNodeQueryResult>(
            `
            SELECT DISTINCT path.nodes[node_index.i] AS node_id
            FROM tr_transit_scenarios AS scenario
            JOIN tr_transit_scenario_services AS scenario_service
                ON scenario_service.scenario_id = scenario.id
            JOIN tr_transit_schedules AS schedule
                ON schedule.service_id = scenario_service.service_id
            JOIN tr_transit_schedule_periods AS schedule_period
                ON schedule_period.schedule_id = schedule.id
            JOIN tr_transit_schedule_trips AS trip
                ON trip.schedule_period_id = schedule_period.id
            JOIN tr_transit_paths AS path
                ON path.id = trip.path_id
            JOIN tr_transit_lines AS line
                ON line.id = path.line_id
            CROSS JOIN LATERAL generate_subscripts(path.nodes, 1) AS node_index(i)
            WHERE scenario.id = ?
              AND (
                  trip.nodes_can_board[node_index.i] IS TRUE
                  OR
                  trip.nodes_can_unboard[node_index.i] IS TRUE
              )
              ${filterConditions.map((condition) => `AND ${condition}`).join('\n              ')}
            `,
            [scenarioId, ...filterBindings]
        );
        const servedNodeIds = rows.map(({ node_id }) => node_id);
        if (servedNodeIds.length === 0) {
            return { polygons: { type: 'FeatureCollection', features: [] } };
        }

        const nodes = await nodeDbQueries.geojsonCollection({ nodeIds: servedNodeIds });
        const points = nodes.features.flatMap(({ geometry }) => {
            if (!geometry || geometry.type !== 'Point') {
                return [];
            }

            const longitude = geometry.coordinates[0];
            const latitude = geometry.coordinates[1];
            if (typeof longitude !== 'number' || typeof latitude !== 'number') {
                return [];
            }

            const center: [number, number] = [longitude, latitude];
            return [{ center, radiusKm: distanceFromNodesMeters / 1000 }];
        });
        const coordinates =
            coverage.attributes.polygonCalculationMethod === 'isochrone'
                ? await generateIsochronePolygonsWithPostGIS(points)
                : await unionCircles(points);

        let populationData: { population: number | null; dataSourceAreaRatio: number } | undefined;

        if (attributes.calculatePopulation && attributes.populationDataSourceName && coordinates.length > 0) {
            populationData = await censusDbQueries.getPopulationInPolygon(
                { type: 'MultiPolygon', coordinates },
                attributes.populationDataSourceName
            );
        }

        const polygons: TransitServiceCoverageResult['polygons'] = {
            type: 'FeatureCollection',
            features:
                coordinates.length > 0
                    ? [
                        {
                            type: 'Feature',
                            geometry: { type: 'MultiPolygon', coordinates },
                            properties: {
                                populationData
                            }
                        }
                    ]
                    : []
        };

        return { polygons };
    }
}

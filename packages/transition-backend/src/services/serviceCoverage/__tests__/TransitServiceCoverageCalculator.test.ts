/*
 * Copyright 2026, Polytechnique Montreal and contributors
 *
 * This file is licensed under the MIT License.
 * License text available at https://opensource.org/licenses/MIT
 */
import knex from 'chaire-lib-backend/lib/config/shared/db.config';
import type { NodeAttributes } from 'transition-common/lib/services/nodes/Node';
import nodeDbQueries from '../../../models/db/transitNodes.db.queries';
import { unionCircles } from '../../../models/db/geometryUtils.db.queries';
import { generateIsochronePolygonsWithPostGIS } from '../../isochrones/IsochronePolygonGenerator';
import { TransitServiceCoverageCalculator } from '../TransitServiceCoverageCalculator';

jest.mock('chaire-lib-backend/lib/config/shared/db.config', () => ({
    raw: jest.fn()
}));
jest.mock('../../../models/db/transitNodes.db.queries', () => ({
    geojsonCollection: jest.fn()
}));
jest.mock('../../../models/db/geometryUtils.db.queries', () => ({
    unionCircles: jest.fn()
}));
jest.mock('../../isochrones/IsochronePolygonGenerator', () => ({
    generateIsochronePolygonsWithPostGIS: jest.fn()
}));

const mockedRaw = knex.raw as jest.Mock;
const mockedNodesGeojson = nodeDbQueries.geojsonCollection as jest.MockedFunction<
    typeof nodeDbQueries.geojsonCollection
>;
const mockedUnionCircles = unionCircles as jest.MockedFunction<typeof unionCircles>;
const mockedGenerateIsochrones = generateIsochronePolygonsWithPostGIS as jest.MockedFunction<
    typeof generateIsochronePolygonsWithPostGIS
>;

describe('TransitServiceCoverageCalculator', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    test('queries served nodes and returns their unioned buffers', async () => {
        mockedRaw.mockResolvedValue({ rows: [{ node_id: 'node-1' }] });
        const node: GeoJSON.Feature<GeoJSON.Point, NodeAttributes> = {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [-73.5, 45.5] },
            properties: {
                id: 'node-1',
                data: {},
                geography: { type: 'Point', coordinates: [-73.5, 45.5] },
                code: 'N1',
                routing_radius_meters: 0,
                default_dwell_time_seconds: 0
            }
        };
        mockedNodesGeojson.mockResolvedValue({ type: 'FeatureCollection', features: [node] });
        const coordinates: GeoJSON.MultiPolygon['coordinates'] = [
            [[[-73.5, 45.5], [-73.4, 45.5], [-73.4, 45.6], [-73.5, 45.5]]]
        ];
        mockedUnionCircles.mockResolvedValue(coordinates);

        const result = await TransitServiceCoverageCalculator.calculateWithPolygons({
            id: 'coverage-1',
            scenarioId: 'scenario-1',
            distanceFromNodesMeters: 500,
            polygonCalculationMethod: 'buffer',
            data: {}
        });

        expect(mockedRaw).toHaveBeenCalledWith(
            expect.stringContaining('trip.schedule_period_id = schedule_period.id'),
            ['scenario-1']
        );
        expect(mockedRaw.mock.calls[0][0]).toContain('schedule_period.schedule_id = schedule.id');
        expect(mockedRaw.mock.calls[0][0]).toContain('generate_subscripts(path.nodes, 1)');
        expect(mockedNodesGeojson).toHaveBeenCalledWith({ nodeIds: ['node-1'] });
        expect(mockedUnionCircles).toHaveBeenCalledWith([{ center: [-73.5, 45.5], radiusKm: 0.5 }]);
        expect(result.polygons.features).toEqual([
            {
                type: 'Feature',
                geometry: { type: 'MultiPolygon', coordinates },
                properties: {}
            }
        ]);
    });

    test('filters served nodes by the selected agencies, lines, and modes', async () => {
        mockedRaw.mockResolvedValue({ rows: [] });

        await TransitServiceCoverageCalculator.calculateWithPolygons({
            id: 'coverage-1',
            scenarioId: 'scenario-1',
            distanceFromNodesMeters: 500,
            only_agencies: ['agency-only'],
            except_agencies: ['agency-excluded'],
            only_lines: ['line-only'],
            except_lines: ['line-excluded'],
            only_modes: ['bus'],
            except_modes: ['rail'],
            data: {}
        });

        const [query, bindings] = mockedRaw.mock.calls[0];
        expect(query).toContain('line.agency_id = ANY (?::uuid[])');
        expect(query).toContain('line.agency_id <> ALL (?::uuid[])');
        expect(query).toContain('line.id = ANY (?::uuid[])');
        expect(query).toContain('line.id <> ALL (?::uuid[])');
        expect(query).toContain('line.mode = ANY (?::varchar[])');
        expect(query).toContain('line.mode <> ALL (?::varchar[])');
        expect(bindings).toEqual([
            'scenario-1',
            ['agency-only'],
            ['agency-excluded'],
            ['line-only'],
            ['line-excluded'],
            ['bus'],
            ['rail']
        ]);
    });

    test('returns an empty polygon collection when no nodes are served', async () => {
        mockedRaw.mockResolvedValue({ rows: [] });

        const result = await TransitServiceCoverageCalculator.calculateWithPolygons({
            id: 'coverage-1',
            scenarioId: 'scenario-1',
            distanceFromNodesMeters: 500,
            polygonCalculationMethod: 'buffer',
            data: {}
        });

        expect(result.polygons.features).toEqual([]);
        expect(mockedNodesGeojson).not.toHaveBeenCalled();
        expect(mockedUnionCircles).not.toHaveBeenCalled();
        expect(mockedGenerateIsochrones).not.toHaveBeenCalled();
    });

    test('calculates walking isochrones around served nodes', async () => {
        mockedRaw.mockResolvedValue({ rows: [{ node_id: 'node-1' }] });
        const node: GeoJSON.Feature<GeoJSON.Point, NodeAttributes> = {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [-73.5, 45.5] },
            properties: {
                id: 'node-1',
                data: {},
                geography: { type: 'Point', coordinates: [-73.5, 45.5] },
                code: 'N1',
                routing_radius_meters: 0,
                default_dwell_time_seconds: 0
            }
        };
        mockedNodesGeojson.mockResolvedValue({ type: 'FeatureCollection', features: [node] });
        const coordinates: GeoJSON.MultiPolygon['coordinates'] = [
            [[[-73.5, 45.5], [-73.4, 45.5], [-73.4, 45.6], [-73.5, 45.5]]]
        ];
        mockedGenerateIsochrones.mockResolvedValue(coordinates);

        const result = await TransitServiceCoverageCalculator.calculateWithPolygons({
            id: 'coverage-1',
            scenarioId: 'scenario-1',
            distanceFromNodesMeters: 500,
            polygonCalculationMethod: 'isochrone',
            data: {}
        });

        expect(mockedGenerateIsochrones).toHaveBeenCalledWith([{ center: [-73.5, 45.5], radiusKm: 0.5 }]);
        expect(mockedUnionCircles).not.toHaveBeenCalled();
        expect(result.polygons.features[0].geometry).toEqual({ type: 'MultiPolygon', coordinates });
    });
});

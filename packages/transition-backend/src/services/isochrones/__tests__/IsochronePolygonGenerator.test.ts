/*
 * Copyright 2026, Polytechnique Montreal and contributors
 *
 * This file is licensed under the MIT License.
 * License text available at https://opensource.org/licenses/MIT
 */
import routingServiceManager from 'chaire-lib-common/lib/services/routing/RoutingServiceManager';
import { getAvailableRoutingCapabilities } from 'chaire-lib-backend/lib/utils/routing/RoutingCapabilities';
import { unionPolygons } from '../../../models/db/geometryUtils.db.queries';
import { generateIsochronePolygonsWithPostGIS } from '../IsochronePolygonGenerator';

jest.mock('chaire-lib-common/lib/services/routing/RoutingServiceManager', () => ({
    __esModule: true,
    default: { getRoutingServiceForEngine: jest.fn() }
}));
jest.mock('chaire-lib-backend/lib/utils/routing/RoutingCapabilities', () => ({
    getAvailableRoutingCapabilities: jest.fn()
}));
jest.mock('../../../models/db/geometryUtils.db.queries', () => ({
    unionPolygons: jest.fn()
}));

const mockedGetCapabilities = getAvailableRoutingCapabilities as jest.MockedFunction<
    typeof getAvailableRoutingCapabilities
>;
const mockedGetRoutingService = routingServiceManager.getRoutingServiceForEngine as jest.Mock;
const mockedUnionPolygons = unionPolygons as jest.MockedFunction<typeof unionPolygons>;

describe('generateIsochronePolygonsWithPostGIS', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    test('returns an empty result without looking up engines when no isochrones are requested', async () => {
        await expect(generateIsochronePolygonsWithPostGIS([])).resolves.toEqual([]);

        expect(mockedGetCapabilities).not.toHaveBeenCalled();
        expect(mockedUnionPolygons).not.toHaveBeenCalled();
    });

    test('generates and unions walking isochrones for the requested distances', async () => {
        mockedGetCapabilities.mockResolvedValue([
            { engine: 'valhalla', modes: ['walking'], methods: ['isochrone'] }
        ]);
        const polygon: GeoJSON.Feature<GeoJSON.Polygon> = {
            type: 'Feature',
            geometry: {
                type: 'Polygon',
                coordinates: [[[-73.5, 45.5], [-73.4, 45.5], [-73.4, 45.6], [-73.5, 45.5]]]
            },
            properties: { contour: 0.5, metric: 'distance' }
        };
        const isochrone = jest.fn().mockResolvedValue({ features: [polygon] });
        mockedGetRoutingService.mockReturnValue({ isochrone });
        const coordinates: GeoJSON.MultiPolygon['coordinates'] = [
            [[[-73.5, 45.5], [-73.4, 45.5], [-73.4, 45.6], [-73.5, 45.5]]]
        ];
        mockedUnionPolygons.mockResolvedValue(coordinates);

        const result = await generateIsochronePolygonsWithPostGIS([
            { center: [-73.5, 45.5], radiusKm: 0.5 }
        ]);

        expect(isochrone).toHaveBeenCalledWith({
            engine: 'valhalla',
            mode: 'walking',
            center: { type: 'Point', coordinates: [-73.5, 45.5] },
            distanceContours: [0.5]
        });
        expect(mockedUnionPolygons).toHaveBeenCalledWith([polygon]);
        expect(result).toBe(coordinates);
    });

    test('fails explicitly when no walking isochrone engine is available', async () => {
        mockedGetCapabilities.mockResolvedValue([]);

        await expect(
            generateIsochronePolygonsWithPostGIS([{ center: [-73.5, 45.5], radiusKm: 0.5 }])
        ).rejects.toThrow('no suitable routing engine is available');
        expect(mockedGetRoutingService).not.toHaveBeenCalled();
    });
});

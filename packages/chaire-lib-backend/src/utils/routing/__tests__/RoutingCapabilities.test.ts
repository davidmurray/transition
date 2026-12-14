/*
 * Copyright 2026, Polytechnique Montreal and contributors
 *
 * This file is licensed under the MIT License.
 * License text available at https://opensource.org/licenses/MIT
 */
import osrmProcessManager from '../../processManagers/OSRMProcessManager';
import valhallaService from '../../valhalla/ValhallaService';
import serverConfig from '../../../config/server.config';
import { getAvailableRoutingCapabilities } from '../RoutingCapabilities';

jest.mock('../../processManagers/OSRMProcessManager', () => ({
    __esModule: true,
    default: { availableRoutingModes: jest.fn() }
}));

jest.mock('../../valhalla/ValhallaService', () => ({
    __esModule: true,
    default: {
        getAvailableRoutingModes: jest.fn(() => ['walking', 'cycling', 'driving']),
        getSupportedCalculations: jest.fn(() => ['route', 'tableFrom', 'tableTo', 'isochrone']),
        isAvailable: jest.fn()
    }
}));

const availableOsrmModesMock = jest.mocked(osrmProcessManager.availableRoutingModes);
const valhallaAvailableMock = jest.mocked(valhallaService.isAvailable);

describe('getAvailableRoutingCapabilities', () => {
    beforeEach(() => {
        serverConfig.routing.valhalla!.enabled = false;
        availableOsrmModesMock.mockClear();
        availableOsrmModesMock.mockResolvedValue([]);
        valhallaAvailableMock.mockClear();
        valhallaAvailableMock.mockResolvedValue(false);
    });

    test('does not call ValhallaService.isAvailable if Valhalla engine is disabled', async () => {
        serverConfig.routing.valhalla!.enabled = false;
        valhallaAvailableMock.mockResolvedValue(true);

        const capabilities = await getAvailableRoutingCapabilities();
        expect(capabilities.map(({ engine }) => engine)).not.toContain('valhalla');
        expect(valhallaAvailableMock).not.toHaveBeenCalled();
    });

    test('does not advertise configured modes when neither engine is enabled or available', async () => {
        expect(await getAvailableRoutingCapabilities()).toEqual([]);
    });

    test('does not advertise Valhalla when enabled but unavailable', async () => {
        serverConfig.routing.valhalla!.enabled = true;

        const capabilities = await getAvailableRoutingCapabilities();

        expect(capabilities.map(({ engine }) => engine)).not.toContain('valhalla');
        expect(valhallaAvailableMock).toHaveBeenCalledTimes(1);
    });

    test('does not advertise Valhalla when available but disabled', async () => {
        valhallaAvailableMock.mockResolvedValue(true);

        const capabilities = await getAvailableRoutingCapabilities();

        expect(capabilities.map(({ engine }) => engine)).not.toContain('valhalla');
    });

    test('advertises Valhalla only when enabled and available', async () => {
        serverConfig.routing.valhalla!.enabled = true;
        valhallaAvailableMock.mockResolvedValue(true);
        availableOsrmModesMock.mockResolvedValue(['walking']);

        const capabilities = await getAvailableRoutingCapabilities();

        expect(capabilities.map(({ engine }) => engine)).toEqual(['osrm', 'valhalla']);
        expect(valhallaAvailableMock).toHaveBeenCalledTimes(1);
    });
});

import type { RoutingEngineCapabilities } from 'chaire-lib-common/lib/services/routing/RoutingService';
import osrmProcessManager from '../processManagers/OSRMProcessManager';
import osrmService from '../osrm/OSRMService';
import valhallaService from '../valhalla/ValhallaService';
import serverConfig from '../../config/server.config';

export const getAvailableRoutingCapabilities = async (): Promise<RoutingEngineCapabilities[]> => {
    const osrmModesPromise = osrmProcessManager.availableRoutingModes();
    const capabilities: RoutingEngineCapabilities[] = [];

    const valhallaModes = valhallaService.getAvailableRoutingModes();
    const valhallaEnabled = serverConfig.routing.valhalla?.enabled === true;
    // Only send a ping request if Valhalla is enabled. Otherwise, HTTP request timeout can hang the backend.
    const valhallaAvailabilityPromise =
        valhallaModes.length > 0 && valhallaEnabled
            ? valhallaService.isAvailable()
            : Promise.resolve(false);

    const [osrmModes, valhallaIsAvailable] = await Promise.all([
        osrmModesPromise,
        valhallaAvailabilityPromise
    ]);

    if (osrmModes.length > 0) {
        capabilities.push({
            engine: 'osrm',
            modes: osrmModes,
            methods: osrmService.getSupportedCalculations()
        });
    }

    if (valhallaModes.length > 0 && valhallaEnabled && valhallaIsAvailable) {
        capabilities.push({
            engine: 'valhalla',
            modes: valhallaModes,
            methods: valhallaService.getSupportedCalculations()
        });
    }

    return capabilities;
};

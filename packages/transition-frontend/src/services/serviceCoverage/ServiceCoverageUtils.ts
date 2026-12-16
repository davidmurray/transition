import serviceLocator from 'chaire-lib-common/lib/utils/ServiceLocator';
import * as Status from 'chaire-lib-common/lib/utils/Status';
import TransitServiceCoverage, {
    type TransitServiceCoverageCalculationOptions,
    type TransitServiceCoverageResult
} from 'transition-common/lib/services/serviceCoverage/TransitServiceCoverage';

export const calculateServiceCoverageMap = async (
    coverage: TransitServiceCoverage,
    options: TransitServiceCoverageCalculationOptions = {}
): Promise<TransitServiceCoverageResult> => {
    return new Promise((resolve, reject) => {
        serviceLocator.socketEventManager.emit(
            'serviceCoverage.calculateWithPolygons',
            coverage.attributes,
            options,
            (mapResult: Status.Status<TransitServiceCoverageResult>) => {
                if (options.isCancelled && options.isCancelled()) {
                    reject('Cancelled');
                }
                if (Status.isStatusOk(mapResult)) {
                    resolve(Status.unwrap(mapResult));
                } else {
                    reject(mapResult.error);
                }
            }
        );
    });
};

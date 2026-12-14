module.exports = {

    projectShortname: 'demo_transition',
    projectDirectory: `${__dirname}/runtime/`,
    auth: {
      localLogin: {
        allowRegistration: true,
        // This will send an email to confirm the user's email address. Email send needs to be configured. By default, users can register and directly login.
        // confirmEmail: true
      }
    },
  
    mapDefaultCenter: {
      lat: 45.5092960,
      lon: -73.4769080
    },

    routing: {
        valhalla: {
            host: null,
            port: 8002,
            autoStart: false,
            enabled: true,
        },
    //   transit: {
    //     defaultEngine: 'trRouting',
    //     engines: {
    //       trRouting: {
    //         single: {
    //           port: 4000,
    //           // Enable caching of connections for all scenarios in trRouting. Will use more memory
    //           cacheAllScenarios: false,
    //           debug: false,
    //           logs: { maxFileSizeKB: 5120, nbFiles: 3 }
    //         },
    //         batch: {
    //           port: 14000,
    //           // Enable caching of connections for all scenarios in trRouting. Will use more memory and may not be necessary for batch calculations as currently there's only one scenario per task
    //           cacheAllScenarios: false,
    //           debug: false,
    //           logs: { maxFileSizeKB: 5120, nbFiles: 3 }
    //         }
    //       }
    //     }
    //   },
    //   // Configuration for simple routing modes, using OSRM-like engines 
    //   driving: {
    //     defaultEngine: 'osrmRouting',
    //     engines: {
    //       osrmRouting: { 
    //         port: 7000, // Port used to access OSRM, either locally or remotely
    //         host: null, // If set to null, localhost will be used. Ignored if autoStart set to true
    //         autoStart: true, // If true, a local instance of OSRM will be started
    //         enabled: true // If true, this mode will be configured, otherwise will be left out
    //       }
    //     }
    //   },
      cycling: {
        defaultEngine: 'osrmRouting',
        engines: {
          osrmRouting: { port: 50061, host: null, autoStart: true, enabled: true },
        }
      },
      walking: {
        defaultEngine: 'osrmRouting',
        engines: {
          osrmRouting: { port: 50060, host: null, autoStart: true, enabled: true },
        }
      },
    //   bus_suburb: {
    //     defaultEngine: 'osrmRouting',
    //     engines: {
    //       osrmRouting: { port: 7110, host: null, autoStart: true, enabled: true }
    //     }
    //   },
      bus_urban: {
        defaultEngine: 'osrmRouting',
        engines: {
          osrmRouting: { port: 50062, host: null, autoStart: true, enabled: true }
        }
      },
    //   rail: {
    //     defaultEngine: 'osrmRouting',
    //     engines: {
    //       osrmRouting: { port: 9000, host: null, autoStart: false, enabled: false }
    //     }
    //   },
    //   tram: {
    //     defaultEngine: 'osrmRouting',
    //     engines: {
    //       osrmRouting: { port: 9100, host: null, autoStart: false, enabled: false }
    //     }
    //   },
    //   tram_train: {
    //     defaultEngine: 'osrmRouting',
    //     engines: {
    //       osrmRouting: { port: 9200, host: null, autoStart: false, enabled: false }
    //     }
    //   },
    //   metro: {
    //     defaultEngine: 'osrmRouting',
    //     engines: {
    //       osrmRouting: { port: 9300, host: null, autoStart: false, enabled: false }
    //     }
    //   },
    //   monorail: {
    //     defaultEngine: 'osrmRouting',
    //     engines: {
    //       osrmRouting: { port: 9400, host: null, autoStart: false, enabled: false }
    //     }
    //   },
    //   cable_car: {
    //     defaultEngine: 'osrmRouting',
    //     engines: {
    //       osrmRouting: { port: 9500, host: null, autoStart: false, enabled: false }
    //     }
    //   },
    },
  
    languages: ['fr', 'en'],
  
    locales: {
      fr: 'fr-CA',
      en: 'en-CA'
    },
    
    languageNames: {
      fr: "Français",
      en: "English"
    },
  
    title: {
      fr: "Démo",
      en: "Demo"
    },
    
    defaultLocale: "fr",
    timezone: "America/Montreal",
    gtfs: {
      socketFileUploaderOptions: {
        uploadDirectory                : 'gtfs',
        fileExtension                  : 'zip',
        renamedFileNameWithoutExtension: 'import',
        acceptTypes                    : ['application/zip'],
        maxFileSizeMB                  : 256,
        chunckSizeMB                   : 10240000,
        overwriteExistingFile          : true
      }
    }
  
};

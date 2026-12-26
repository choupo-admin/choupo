/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

#include "UnitOperation.H"

// All built-in unit operations are listed here.  To add a new one: #include
// its header below, add one registerType() line inside registerBuiltins().
#include "distillation/DistillationColumn.H"
#include "distillation/ShortcutColumn.H"
#include "flash/AdiabaticFlash.H"
#include "flash/IsothermalFlash.H"
#include "crystallisation/Crystalliser.H"
#include "heatTransfer/Evaporator.H"
#include "heatTransfer/HeatExchanger.H"
#include "heatTransfer/Heater.H"
#include "heatTransfer/MultiStreamHX.H"
#include "heatTransfer/PhaseChanger.H"
#include "heatTransfer/SolidDryer.H"
#include "heatTransfer/ConvectiveDryer.H"
#include "heatTransfer/EvaporativeDryer.H"
#include "heatTransfer/CoolingTower.H"
#include "heatTransfer/SprayDryer.H"
#include "heatTransfer/atomizer/Atomizer.H"
#include "rotating/Compressor.H"
#include "rotating/ElectricLoad.H"
#include "rotating/Pump.H"
#include "rotating/PressureExchanger.H"
#include "rotating/Turbine.H"
#include "hydraulics/Pipe.H"
#include "agitation/AgitatedVessel.H"
#include "hydraulics/PneumaticConveyor.H"
#include "membrane/SpiralWoundModule.H"
#include "membrane/massTransfer/MassTransferModel.H"
#include "membrane/osmotic/OsmoticModel.H"
#include "membrane/pressureDrop/PressureDropModel.H"
#include "mixer/Mixer.H"
#include "mixer/ReagentDoser.H"
#include "mixer/Splitter.H"
#include "reactor/CSTR.H"
#include "reactor/ConversionReactor.H"
#include "reactor/GibbsReactor.H"
#include "reactor/PFR.H"
#include "reactor/EquilibriumReactor.H"
#include "saturation/BubblePoint.H"
#include "saturation/DewPoint.H"
#include "separation/Absorber.H"
#include "separation/Stripper.H"
#include "separation/packed/PackedAbsorber.H"
#include "separation/Cyclone.H"
#include "solids/Mill.H"
#include "solids/millModel/MillModels.H"
#include "solids/Classifier.H"
#include "solids/Screen.H"
#include "solids/Hydrocyclone.H"
#include "solids/CakeFilter.H"
#include "solids/Thickener.H"
#include "solids/SedimentingCentrifuge.H"
#include "solids/classifierModel/PartitionCurves.H"
#include "separation/BagFilter.H"
#include "separation/DeclaredSeparator.H"
#include "separation/GasSolidSplitter.H"
#include "separation/IonExchanger.H"
#include "separation/PSA.H"
#include "separation/TSATwinBed.H"
#include "separation/Extractor.H"
#include "electrochem/ElectrodialysisStack.H"
#include "valve/Valve.H"
#include "ejector/Ejector.H"
#include "storage/StorageTank.H"

#include <map>
#include <memory>
#include <stdexcept>

namespace Choupo {

std::map<std::string, UnitOperation::Factory>& UnitOperation::registry()
{
    static std::map<std::string, Factory> r;
    return r;
}

void UnitOperation::registerType(const std::string& name, Factory f)
{
    registry()[name] = std::move(f);
}

std::unique_ptr<UnitOperation> UnitOperation::New(const std::string& type)
{
    auto it = registry().find(type);
    if (it == registry().end())
    {
        std::string avail;
        for (const auto& kv : registry()) avail += " " + kv.first;
        throw std::runtime_error("UnitOperation::New: unknown type '"
            + type + "'.  Available:" + avail);
    }
    return it->second();
}

std::unique_ptr<UnitOperation> UnitOperation::New(const DictPtr& dict)
{
    return New(dict->lookupWord("type"));
}

std::vector<std::string> UnitOperation::availableTypes()
{
    std::vector<std::string> v;
    v.reserve(registry().size());
    for (const auto& kv : registry()) v.push_back(kv.first);
    return v;
}

//  WHICH KINDS A TYPE READS.  Asked of the class every time, never cached and
//  never tabulated: the declaration lives in the unit's own
//  `readsInteriorKinds()` override and this is only the door to it.  A type
//  the registry does not know, or one whose constructor throws, reads
//  nothing -- and saying nothing here is right, because the two callers judge
//  an unknown type differently (the flowsheet has already refused it; the
//  writer is describing a file for a unit that ran).
std::string UnitOperation::companionRefusal(const std::string& type, const std::string& unit,
                                            const std::string& block)
{
    return "unit '" + unit + "' (type " + type + "): `" + block + " { ...; thermo <variant>; }` selects a"
           " property variant for a part of the unit, and a " + type + " reads no package of its own for `"
         + block + "`.  Only a distillation column's `condenser { type decanter; }` does today; a unit's"
           " own variant is written at the unit's level (`thermo <variant>;` beside `operation { }`).";
}

void UnitOperation::setCompanion(const std::string& block, const ThermoPackage& package,
                                 const std::string& variant, const std::string& unit)
{
    if (!acceptsCompanion(block))
        throw std::runtime_error(companionRefusal(type(), unit, block));
    companions_[block] = Companion{ &package, variant };
}

std::vector<std::string> UnitOperation::interiorKindsRead(const std::string& type)
{
    try
    {
        return New(type)->readsInteriorKinds();
    }
    catch (const std::exception&)
    {
        return {};
    }
}

void UnitOperation::registerBuiltins()
{
    auto reg = [](const std::string& name, auto&& maker)
    {
        registerType(name, std::forward<decltype(maker)>(maker));
    };

    reg("cstr",               []{ return std::make_unique<CSTR>();               });
    reg("conversionReactor",  []{ return std::make_unique<ConversionReactor>();  });
    reg("pfr",                []{ return std::make_unique<PFR>();                });
    reg("gibbsReactor",       []{ return std::make_unique<GibbsReactor>();       });
    reg("equilibriumReactor", []{ return std::make_unique<EquilibriumReactor>();  });
    reg("REquil",             []{ return std::make_unique<EquilibriumReactor>();  });   // alias
    reg("isothermalFlash",    []{ return std::make_unique<IsothermalFlash>();    });
    reg("flash",              []{ return std::make_unique<IsothermalFlash>();    });   // alias
    reg("adiabaticFlash",     []{ return std::make_unique<AdiabaticFlash>();     });
    reg("bubbleT",            []{ return std::make_unique<BubblePoint>();        });
    reg("dewT",               []{ return std::make_unique<DewPoint>();           });
    reg("heater",             []{ return std::make_unique<Heater>();             });
    reg("heatExchanger",      []{ return std::make_unique<HeatExchanger>();      });
    reg("multiStreamHX",      []{ return std::make_unique<MultiStreamHX>();      });
    reg("MHeatX",             []{ return std::make_unique<MultiStreamHX>();      });   // alias
    reg("evaporator",         []{ return std::make_unique<Evaporator>();         });
    reg("phaseChanger",       []{ return std::make_unique<PhaseChanger>();       });
    reg("boiler",             []{ return std::make_unique<PhaseChanger>();       });   // alias
    reg("condenser",          []{ return std::make_unique<PhaseChanger>();       });   // alias
    reg("sprayDryer",         []{ return std::make_unique<SprayDryer>();         });
    reg("solidDryer",         []{ return std::make_unique<SolidDryer>();         });
    reg("convectiveDryer",    []{ return std::make_unique<ConvectiveDryer>();    });
    reg("evaporativeDryer",   []{ return std::make_unique<EvaporativeDryer>();   });
    reg("coolingTower",       []{ return std::make_unique<CoolingTower>();       });
    reg("crystalliser",       []{ return std::make_unique<Crystalliser>();       });
    reg("compressor",         []{ return std::make_unique<Compressor>();         });
    reg("turbine",            []{ return std::make_unique<Turbine>();            });
    reg("pump",               []{ return std::make_unique<Pump>();               });
    //  The seawater-RO energy-recovery device (2026-11-01, DEV.md 4c C192):
    //  two liquids exchange pressure by displacement in a rotor's ducts.
    reg("pressureExchanger",  []{ return std::make_unique<PressureExchanger>();  });
    reg("electricLoad",       []{ return std::make_unique<ElectricLoad>();       });
    reg("mixer",              []{ return std::make_unique<Mixer>();              });
    reg("reagentDoser",       []{ return std::make_unique<ReagentDoser>();       });
    reg("splitter",           []{ return std::make_unique<Splitter>();           });
    reg("valve",              []{ return std::make_unique<Valve>();              });
    reg("ejector",            []{ return std::make_unique<Ejector>();            });
    //  A BUFFER: it holds material and changes nothing about it.  Added
    //  2026-09-08 so a plant can report the inventory its economics rest on.
    reg("storageTank",        []{ return std::make_unique<StorageTank>();        });
    reg("pipe",               []{ return std::make_unique<Pipe>();               });
    reg("agitatedVessel",     []{ return std::make_unique<AgitatedVessel>();     });
    reg("pneumaticConveyor",  []{ return std::make_unique<PneumaticConveyor>();  });
    reg("distillationColumn", []{ return std::make_unique<DistillationColumn>(); });
    reg("column",             []{ return std::make_unique<DistillationColumn>(); });   // alias
    reg("absorber",           []{ return std::make_unique<Absorber>();           });
    reg("stripper",           []{ return std::make_unique<Stripper>();           });
    reg("packedAbsorber",     []{ return std::make_unique<PackedAbsorber>();     });
    reg("cyclone",            []{ return std::make_unique<Cyclone>();            });
    reg("bagFilter",          []{ return std::make_unique<BagFilter>();          });
    reg("gasSolidSplitter",   []{ return std::make_unique<GasSolidSplitter>();   });
    reg("declaredSeparator",  []{ return std::make_unique<DeclaredSeparator>();  });
    //  SIZE REDUCTION (2026-11-12, DEV.md 4c C361 slice 2): a breakage
    //  population balance on the case's size grid.
    reg("mill",               []{ return std::make_unique<Mill>();               });
    //  CLASSIFICATION (C361 slice 3): a partition curve on the size grid.
    reg("classifier",         []{ return std::make_unique<Classifier>();         });
    reg("screen",             []{ return std::make_unique<Screen>();             });
    reg("hydrocyclone",       []{ return std::make_unique<Hydrocyclone>();       });
    //  SOLID-LIQUID SEPARATION (C361 slice 4): cake filtration, a thickener
    //  from a settling test, a sedimenting centrifuge by Sigma theory.
    reg("cakeFilter",         []{ return std::make_unique<CakeFilter>();         });
    reg("thickener",          []{ return std::make_unique<Thickener>();          });
    reg("sedimentingCentrifuge", []{ return std::make_unique<SedimentingCentrifuge>(); });
    reg("ionExchanger",       []{ return std::make_unique<IonExchanger>();       });
    reg("psa",                []{ return std::make_unique<PSA>();                });
    reg("tsaTwinBed",         []{ return std::make_unique<TSATwinBed>();         });
    reg("extractor",          []{ return std::make_unique<Extractor>();          });
    reg("extract",            []{ return std::make_unique<Extractor>();          });   // alias
    reg("electrodialysisStack",[]{ return std::make_unique<ElectrodialysisStack>(); });
    reg("shortcutColumn",     []{ return std::make_unique<ShortcutColumn>();     });
    reg("FUG",                []{ return std::make_unique<ShortcutColumn>();     });   // alias
    reg("spiralWoundModule",  []{ return std::make_unique<SpiralWoundModule>();  });
    reg("membraneSW",         []{ return std::make_unique<SpiralWoundModule>();  });   // alias

    // Membrane sub-model registries (feed-channel mass-transfer, pressure
    // drop, osmotic pressure) --- selectable via the unit's `operation`
    // sub-blocks `massTransfer { model …; }`, `pressureDrop { model …; }`,
    // `osmotic { model …; }`.
    MassTransferModel::registerBuiltins();
    PressureDropModel::registerBuiltins();
    OsmoticModel    ::registerBuiltins();

    // Spray-dryer atomizer registry (rotary / pressure-swirl / twin-fluid),
    // selected via the SprayDryer `operation { atomiser { model …; } }` block.
    Atomizer::registerBuiltins();

    // Mill sub-model registries: the selection function (the `model` word of
    // a `mill` unit) and the breakage function (`breakage { model ...; }`).
    SelectionFunction::registerBuiltins();
    BreakageFunction::registerBuiltins();

    // Partition curves of the size classifiers (`partition { model ...; }`).
    PartitionCurve::registerBuiltins();
}

} // namespace Choupo

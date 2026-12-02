#pragma once

#include "FieldpaneSourceTextShadowNode.h"

#include <react/renderer/componentregistry/ComponentDescriptorProviderRegistry.h>
#include <react/renderer/core/ConcreteComponentDescriptor.h>

namespace facebook::react {
using FieldpaneSourceTextComponentDescriptor =
    ConcreteComponentDescriptor<FieldpaneSourceTextShadowNode>;

void FieldpaneSourceTextSpec_registerComponentDescriptorsFromCodegen(
    std::shared_ptr<const ComponentDescriptorProviderRegistry> registry);
} // namespace facebook::react

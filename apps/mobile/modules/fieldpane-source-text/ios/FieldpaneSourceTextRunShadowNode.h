#pragma once

#include <react/renderer/components/FieldpaneSourceTextSpec/EventEmitters.h>
#include <react/renderer/components/FieldpaneSourceTextSpec/Props.h>
#include <react/renderer/components/FieldpaneSourceTextSpec/States.h>
#include <react/renderer/components/view/ConcreteViewShadowNode.h>

namespace facebook::react {
extern const char FieldpaneSourceTextRunComponentName[];

using FieldpaneSourceTextRunShadowNode =
    ConcreteViewShadowNode<FieldpaneSourceTextRunComponentName, FieldpaneSourceTextRunProps,
                           FieldpaneSourceTextRunEventEmitter, FieldpaneSourceTextRunState>;
} // namespace facebook::react

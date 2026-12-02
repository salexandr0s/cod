#pragma once

#include "HybridFieldpaneHighlightsSpec.hpp"

namespace margelo::nitro::fieldpanehighlights {

class HybridFieldpaneHighlights : public HybridFieldpaneHighlightsSpec {
public:
  HybridFieldpaneHighlights() : HybridObject(TAG) {}

  std::optional<std::shared_ptr<ArrayBuffer>> tokenize(SourceText source,
                                                       double language) override;
};

} // namespace margelo::nitro::fieldpanehighlights

#import "FieldpaneSourceTextRun.h"
#import <React/RCTFabricComponentsPlugins.h>
#import "FieldpaneSourceTextRunComponentDescriptor.h"
#import <react/renderer/components/FieldpaneSourceTextSpec/Props.h>
#import <react/renderer/components/FieldpaneSourceTextSpec/RCTComponentViewHelpers.h>

using namespace facebook::react;

@interface FieldpaneSourceTextRun () <RCTFieldpaneSourceTextRunViewProtocol>

@end

@implementation FieldpaneSourceTextRun {
  NSString *_text;
}

+ (ComponentDescriptorProvider)componentDescriptorProvider {
  return concreteComponentDescriptorProvider<
      FieldpaneSourceTextRunComponentDescriptor>();
}

- (instancetype)initWithFrame:(CGRect)frame {
  if (self = [super initWithFrame:frame]) {
    static const auto defaultProps =
        std::make_shared<const FieldpaneSourceTextRunProps>();
    _props = defaultProps;
  }
  return self;
}

- (void)updateProps:(Props::Shared const &)props
           oldProps:(Props::Shared const &)oldProps {
  const auto &oldViewProps =
      *std::static_pointer_cast<FieldpaneSourceTextRunProps const>(_props);
  const auto &newViewProps =
      *std::static_pointer_cast<FieldpaneSourceTextRunProps const>(props);

  if (newViewProps.text != oldViewProps.text) {
    NSString *text = [NSString stringWithUTF8String:newViewProps.text.c_str()];
    _text = text;
  }

  [super updateProps:props oldProps:oldProps];
}

+ (BOOL)shouldBeRecycled {
  return NO;
}

Class<RCTComponentViewProtocol> FieldpaneSourceTextRunCls(void) {
  return FieldpaneSourceTextRun.class;
}

@end

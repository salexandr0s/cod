#import <React/RCTUIManager.h>
#import <React/RCTViewManager.h>

@interface FieldpaneSourceTextManager : RCTViewManager
@end

@implementation FieldpaneSourceTextManager

RCT_EXPORT_MODULE(FieldpaneSourceText)

- (UIView *)view {
  return [[UIView alloc] init];
}

@end

@interface FieldpaneSourceTextRunManager : RCTViewManager
@end

@implementation FieldpaneSourceTextRunManager

RCT_EXPORT_MODULE(FieldpaneSourceTextRun)

- (UIView *)view {
  return nil;
}

@end

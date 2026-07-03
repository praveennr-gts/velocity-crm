namespace VelocityCRM.Core.StyleColors;

public interface IStyleColorsRepository
{
    // Style settings (broker + agent)
    Task<StyleSettingsDto?>              GetStyleSettingsAsync(Guid? orgId, Guid? appUserId, string websiteType);
    Task                                 SaveStyleSettingsAsync(Guid? orgId, Guid? appUserId, string websiteType, SaveStyleSettingsRequest req);

    // Global catalog lookups
    Task<IEnumerable<StyleFontDto>>      GetFontsAsync(string websiteType, Guid? orgId);
    Task<IEnumerable<ColorCollectionDto>> GetColorCollectionsAsync(string websiteType);
    Task<IEnumerable<HeaderStyleDto>>    GetHeaderStylesAsync(string websiteType);
    Task<IEnumerable<PresetColorDto>>    GetPresetColorsAsync(string websiteType);

    // Style section JSON blob (broker + agent)
    Task<StyleSectionDto?>  GetStyleSectionAsync(Guid? orgId, Guid? appUserId, string websiteType);
    Task                    SaveStyleSectionAsync(Guid? orgId, Guid? appUserId, string websiteType, string? json);

    // Footer text (broker only)
    Task<FooterTextDto?>    GetFooterTextAsync(Guid orgId);
    Task                    SaveFooterTextAsync(Guid orgId, string? text);
}

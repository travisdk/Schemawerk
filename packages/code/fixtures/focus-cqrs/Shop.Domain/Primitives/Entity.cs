namespace Shop.Domain.Primitives;

public abstract class Entity<TId>
{
    public TId Id { get; protected set; } = default!;
}

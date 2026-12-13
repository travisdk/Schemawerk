namespace Bookings.Domain;

public abstract class Entity<TId>
{
    public TId Id { get; protected set; }
}

public abstract class Lookup<TKey>
{
    public TKey Key { get; set; }
}
